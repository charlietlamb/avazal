# Ledger data model v2: links, work items, identity, Jev, search

This proposal turns Charlie's linking decisions into concrete Postgres tables, measured at 1M events. It is stacked on the server spike (#1217, `ac2a110`) and does not change `packages/ledger/src`. Everything here was prototyped in a `ledger_dm` bench schema (`packages/ledger/bench/data-model-schema.sql`) over the #1217 `ledger` schema. Results are in `bench/results/data-model-1m.json` and `data-model-tail.json`.

The decisions it builds on: group into work items (decided); deterministic first with Jev for the rest, around a long-running anchor (decided); Jev proposes identity joins that a dashboard confirms (decided); how uncertain links are scored and used (open, §9).

## 1. The changes

1. **Links become an append-only assertion log with a current-view projection.** `ledger.link_log` records who asserted each link, with tier, confidence, evidence and linker version. `ledger.edges` is the current view, written in the same transaction, and replaces `ledger.refs`.
2. **One tier enum for every edge, and `derived` goes.** The tiers are `verified | asserted | extracted | inferred | confirmed | rejected`. Text is no longer parsed in the append transaction. The async linker writes `extracted` links, and bare URLs or keys in free text become `mentions`, which give context but never bridge.
3. **Work items are first-class.** `ledger.work_items` and `ledger.work_members` hold the projection. Lifecycle changes are ledger events on `work:wrk_…`, so history replays. Timeline groups by work item, and triggers key on `(trigger, work_id)`.
4. **One seq, one lock, snapshots that cover everything.** Events, link rows, identity rows and membership changes share one sequence, under the per-org watermark lock. A cursor's `asOfSeq` therefore pins identities, links and membership as well as events.
5. **Identity becomes join assertions.** `ledger.identity_log` plus an `identities` projection replace the hard map. Verified joins apply automatically, Jev joins are suggestions, and admin decisions are sticky.
6. **Jev runs as row-state jobs off the live tail,** never in the append transaction. Its cost is held by a Postgres budget reserved atomically, one job per dirty thread root, and idempotency per (key, version, evidence).
7. **Search uses a bounded recent-first scan with an exact fallback.** Its worst p95 is 85 ms with readers and writers. A time box covers the remaining worst case.
8. **The live tail runs LISTEN first, then catch-up from seq, then a periodic drain.** This fixes the plan's replay-before-LISTEN gap.

## 2. Decision table

| Choice | Recommended | Rejected and why | Evidence (1M) |
|---|---|---|---|
| Link storage | Append-only `link_log` plus a same-transaction `edges` projection | A view folding the log on every read: each chain hop would have to reduce the log. Read-time from `events.body` refs: can't hold retractions, human decisions or linker output | Log plus projection append of 100 links: 11.1 ms p95. Chain over `edges`: 5.9 ms p95, against 6.2 ms over `refs` |
| Envelope refs | Written to `edges` in the append transaction (tier `verified`/`asserted`) | Keeping `ledger.refs` beside `edges`: two read paths with diverging labels (audit finding 4) | Append 100: 40.4 ms p95 with edges, 68.2 ms with refs (same work, within noise) |
| Parsed text | The async linker writes `extracted`. Bare URLs and keys in free text are `mentions` | Parsing at append as `derived` bridges: the decoy "was X fixed by <url>?" joins every chain | Node precision 90.5% if parsed text bridges, 98.98% with `mentions` (spike trusted baseline: 99.08%) |
| Sequence | One `ledger.seq` for events, links, identity and membership, taken under the org watermark lock | Per-table sequences with a composite cursor: three watermarks on every read and cursor. Timestamps: not commit-ordered | Two ingest writers' append 100 p95: 55.8 ms alone, 64.7 ms with a concurrent linker writer (+16%) |
| Work membership history | Validity ranges (`seq`, `until_seq`) on `work_members` | Delete and reinsert: a page 2 changes under a cursor (audit finding 2). Membership events only: rebuild on every read | Merge remap: 3.5 ms p95. After a remap, the pinned page 2 is byte-identical and the live page changes |
| Identity | `identity_log` plus `identities` projection. Cursor reads fold the log as of seq | Hard `identities` map: no proposals, no reversal, no as-of | Person timeline p95: hard map 7.0, projection 7.7, log as-of 7.6 ms |
| Trigger key | `(trigger, work_id)` with transitions, evaluated in seq order | `(trigger, chain)`: there is no chain id and chains split across pages (spikes Q5) | Late trusted link re-evaluation 13.8 ms p95. Fires 3 of 5 triggers once, and replay fires 0 |
| Inferred links | Suggestions with confidence. Never a bridge, never a trigger path (option A, §9) | Probabilistic membership (option C) | Inferred-link write with no re-evaluation: 7.0 ms p95 |
| Search | Recent 2,000 rows first, then an exact GIN tail with a time box | 30-day window (−15% only), expanding windows (unstable 14–175 ms), GIN `fastupdate=off` (no read gain, append +47%), tsvector/trigram (plaintext index breaks sealing), per-term frequency stats (write amplification, leaks term frequency), per-org partitions (the hot org is 449k rows on its own) | Worst p95 85 ms loaded, against a baseline common-term p95 of 208 ms |
| Live tail | LISTEN, catch up from seq, wake-and-catch-up on notify, drain every 30 s | Replay then LISTEN: loses a commit in the gap | Replay-first lost 1 of 2 commits until the drain. LISTEN-first lost 0. Four concurrent writers lost 4/2000 without the commit-order lock, 0 with it |
| Jev client | A thin HTTP client in `packages/ledger` (`links/jev-judge.ts`, already on the linking branch) | Importing `@avazal/ai`: breaks the workspace-free boundary. A shared package: one 100-line client doesn't justify one | – |

## 3. Schema

```mermaid
erDiagram
  events ||--o{ edges : "from_ref (event id or subject)"
  link_log ||--|| edges : "projects (latest per key, humans sticky)"
  edges }o--o{ work_members : "via_key"
  work_items ||--o{ work_members : "work_id"
  work_items ||--o{ events : "lifecycle events on work:wrk_…"
  identity_log ||--|| identities : "projects"
  identities }o--o{ events : "actor"
  work_items ||--o{ trigger_state : "(trigger, work_id)"
  trigger_state ||--o{ fires : "(trigger, work_id, transition)"
  link_jobs }o--|| budgets : "reserve, settle"
```

DDL sketch for the `ledger` schema. The bench version is `bench/data-model-schema.sql`, which the scenario lab applies.

```sql
CREATE SEQUENCE ledger.seq;                       -- events.seq DEFAULT nextval('ledger.seq'), replaces the identity column

CREATE TABLE ledger.link_log (
  org_id text NOT NULL,
  seq bigint NOT NULL DEFAULT nextval('ledger.seq'),
  key bytea NOT NULL,                             -- sha256([from, to, rel]) truncated to 16 bytes, shared with the linker (links/link.ts linkKey)
  op text NOT NULL CHECK (op IN ('assert', 'retract')),
  from_ref text COLLATE "C" NOT NULL,             -- event id (pairwise evidence) or subject (thread-level)
  to_ref text COLLATE "C" NOT NULL,
  rel text NOT NULL,
  tier text NOT NULL CHECK (tier IN ('extracted', 'inferred', 'confirmed', 'rejected')),
  confidence real NOT NULL CHECK (confidence BETWEEN 0 AND 1),
  method text NOT NULL,
  linker_version text NOT NULL,                   -- linker@1/scorer@<hash>/judge:jev-1.13.0
  evidence jsonb NOT NULL,                        -- ≤20 items; quotes sealed under the evidence event's source key
  evidence_hash bytea NOT NULL,
  decided_by text,                                -- per_… on human rows only
  PRIMARY KEY (org_id, seq)
);
CREATE UNIQUE INDEX link_log_machine ON ledger.link_log (org_id, key, linker_version, op, evidence_hash)
  WHERE decided_by IS NULL;                       -- rerun of the same input and version is a no-op
CREATE INDEX link_log_key ON ledger.link_log (org_id, key, seq DESC);

CREATE TABLE ledger.edges (                       -- replaces ledger.refs
  org_id text NOT NULL, key bytea NOT NULL,
  from_ref text COLLATE "C" NOT NULL, to_ref text COLLATE "C" NOT NULL,
  rel text NOT NULL,
  rel_class text NOT NULL CHECK (rel_class IN ('cluster', 'shared', 'context')),
  tier text NOT NULL CHECK (tier IN ('verified', 'asserted', 'extracted', 'inferred', 'confirmed', 'rejected')),
  confidence real NOT NULL,
  origin text NOT NULL CHECK (origin IN ('envelope', 'log')),
  seq bigint NOT NULL, until_seq bigint,
  PRIMARY KEY (org_id, key, seq)
);
CREATE UNIQUE INDEX edges_current ON ledger.edges (org_id, key) WHERE until_seq IS NULL;
CREATE INDEX edges_from ON ledger.edges (org_id, from_ref) WHERE until_seq IS NULL;
CREATE INDEX edges_to ON ledger.edges (org_id, to_ref) WHERE until_seq IS NULL;

CREATE TABLE ledger.work_items (
  org_id text NOT NULL, id text COLLATE "C" NOT NULL,   -- wrk_ + hash(org, first anchor subject): replay gives the same id
  state text NOT NULL CHECK (state IN ('open', 'closed', 'merged')),
  anchor text COLLATE "C" NOT NULL, merged_into text COLLATE "C",
  opened_at timestamptz NOT NULL, last_at timestamptz NOT NULL, seq bigint NOT NULL,
  PRIMARY KEY (org_id, id)
);
CREATE TABLE ledger.work_members (
  org_id text NOT NULL, subject text COLLATE "C" NOT NULL, work_id text COLLATE "C" NOT NULL,
  kind text NOT NULL CHECK (kind IN ('part_of', 'touches')),
  via_key bytea, seq bigint NOT NULL, until_seq bigint,
  PRIMARY KEY (org_id, subject, work_id, seq)
);
CREATE UNIQUE INDEX work_members_primary ON ledger.work_members (org_id, subject)
  WHERE kind = 'part_of' AND until_seq IS NULL;
CREATE INDEX work_members_work ON ledger.work_members (org_id, work_id, subject);

CREATE TABLE ledger.identity_log (
  org_id text NOT NULL, seq bigint NOT NULL DEFAULT nextval('ledger.seq'),
  actor text NOT NULL, person_id text NOT NULL,
  op text NOT NULL CHECK (op IN ('assert', 'retract')),
  tier text NOT NULL CHECK (tier IN ('verified', 'extracted', 'inferred', 'confirmed', 'rejected')),
  confidence real NOT NULL, method text NOT NULL, linker_version text NOT NULL,
  evidence jsonb NOT NULL DEFAULT '[]', decided_by text,
  PRIMARY KEY (org_id, seq)
);
CREATE TABLE ledger.identities (                  -- projection; reads join WHERE applied
  org_id text NOT NULL, actor text NOT NULL, person_id text NOT NULL,
  tier text NOT NULL, confidence real NOT NULL, applied boolean NOT NULL, seq bigint NOT NULL,
  PRIMARY KEY (org_id, actor, person_id)
);
CREATE UNIQUE INDEX identities_applied ON ledger.identities (org_id, actor) WHERE applied;

CREATE TABLE ledger.link_jobs (                   -- invariant 7: every handoff is a row
  org_id text NOT NULL, root text COLLATE "C" NOT NULL, linker_version text NOT NULL,
  state text NOT NULL CHECK (state IN ('pending', 'leased', 'done', 'skipped', 'failed')),
  reason text,                                    -- over_budget | disabled | judge_down | backlog
  dirty_seq bigint NOT NULL, done_seq bigint,
  due_at timestamptz NOT NULL, lease_until timestamptz, attempts int NOT NULL DEFAULT 0,
  PRIMARY KEY (org_id, root, linker_version)
);
CREATE INDEX link_jobs_due ON ledger.link_jobs (due_at) WHERE state = 'pending';

-- plan §8 ledger.budgets gains a pool: (org_id, day, pool) with pool in ('runs', 'fit', 'links')
-- columns cap_usd, reserved_usd, spent_usd

CREATE TABLE ledger.trigger_state (
  org_id text NOT NULL, trigger_id text NOT NULL, work_id text COLLATE "C" NOT NULL,
  holds boolean NOT NULL, armed boolean NOT NULL, transitions int NOT NULL, seq bigint NOT NULL,
  PRIMARY KEY (org_id, trigger_id, work_id)
);
-- ledger.fires unique (trigger_id, event_id) or (trigger_id, work_id, transition), with cause_seq
```

**Write rules.** Every writer that takes a seq first locks `ledger.watermarks` for the org, then calls `nextval`, then sets the watermark in the same transaction. That covers append, the linker, identity decisions, membership changes and lifecycle events. Within an org, seq order is then commit order, which the tail and snapshots rely on. The `edges` upsert applies the sticky-human rule: a machine row never replaces a current `confirmed` or `rejected` edge, though it is still logged. A change closes the current row (`until_seq`) and inserts the new one.

**Bridge rule.** A bridge is `rel_class <> 'context' AND tier IN ('verified', 'asserted', 'extracted', 'confirmed')`. It is computed at read time, so changing the confidence policy (§9) never rewrites rows. Relation classes come from the linker contract (`link-record.md`): `cluster` merges work items, `shared` (`ships`, `contains`) attaches without merging, and `context` (`mentions`) never bridges.

**Rebuild.** The projections are rebuildable from `events.body` refs, `link_log` and `identity_log`. At 1M across all orgs: edges from envelope refs 4.3 s, edges from the log 0.6 s, work items and members 5.8 s, identities under 0.1 s, about 11 s in total.

## 4. Links as assertions

- **Invariant 1 holds for the logs.** `link_log` and `identity_log` are insert-only. The projections (`edges`, `work_members`, `identities`, `trigger_state`) are derived state and may be updated, but the history they need for snapshots is kept as closed ranges, not overwrites.
- **Invariant 8 becomes the tier enum.** Every read that returns a ref returns `{ to, rel, tier, confidence? }` from `edges`: `timeline`, `work`, search's `detailed` format and agent context. There is one source, so the labels can't drift between reads (audit finding 4). Confidence is returned only for `inferred`.
- **Retraction and supersession.** The latest row per key, by seq, wins. A linker `retract` withdraws its own assertion. Human rows win over machine rows whatever their seq. A new linker version supersedes by key, so old rows stay for audit.
- **Evidence.** Up to 20 items: `{ eventId, field, quote ≤200 chars, features, judge: { model, answer } }`. Quotes are sealed under the evidence event's source key scope, so removing a source shreds them.
- **Measured cost.** Appending 100 links to the log and projection, with the watermark update, takes 7.8 / 11.1 ms (p50/p95). The chain walk over `edges` is 5.1 / 5.9 ms, against 4.9 / 6.2 ms over `refs`, within the 50 ms target. At 1M, `edges` holds 187k rows and 74 MB, about the same as `refs` (73–95 MB). The log holds 36k synthetic rows in 21 MB.

## 5. Work items

**Identity.** `wrk_` plus a hash of the org and the first anchor subject: a ticket, or a PR when there is no ticket. Ids are deterministic, so a replay rebuilds the same ids and a split re-forms the old id.

**Creation, deterministic first.** The work deriver consumes the live tail after the linker. A component of subjects joined by trusted `cluster` bridges gets a work item once it contains a ticket or PR. A Slack thread with no anchor stays an ungrouped subject in timeline until a trusted link attaches it, and Jev suggestions don't attach it (§9).

**Membership.** Members are subjects, not events: every event on a member subject belongs to the work item, so a new reply needs no new row. `part_of` is exclusive and comes from `cluster` bridges. `touches` is shared and comes from `shared` bridges, so one deploy touches every work item it ships without merging them. `via_key` names the edge that put the subject there.

**Lifecycle as events.** `avazal.work.opened|closed|reopened|merged|split|settled` are appended on subject `work:wrk_…` from the org's built-in `ledger` source. Triggers can match them; they are not filtered like agent-run output.

- Close: when the ticket anchor reaches a done state. With no ticket, when every `part_of` PR is merged or closed.
- Reopen: when the ticket reopens or a trusted `part_of` open PR attaches.
- Merge: when a trusted cluster link joins two items. The older item (lower opened seq) survives, and the younger becomes `merged` with `merged_into` set. Its members' ranges close and reopen under the survivor: 3.5 ms p95 per merge.
- Split: when a cluster link is retracted or rejected. Components are re-derived, and each keeps or regains the id of its own first anchor.

**Reads.** `work.get` takes an event id, subject or work id and resolves it to the work item. It returns the members, their events in time order (500 at most), refs with tier, and suggestions (inferred edges touching members, with confidence): 4.1 ms p95 over 50 sampled items and 2.1 ms on a fixture chain. A shared-only subject such as a deploy returns the work items it touches. The `chain` walk remains internally, to derive membership and provenance.

**Timeline (spikes Q5 resolved).** A person's timeline groups touched subjects by `part_of` work item, ungrouped subjects stand alone, and it pages by `(last_at, group_id)` at `asOfSeq`. A group can no longer split across pages. At 1M, 26 groups per page (14 of them work items) and 0 duplicates across pages. Page 1 / page 2 p95: 9.9 / 9.7 ms for today against a 20 ms target, and 61 / 62 ms for a week.

**Triggers.** `trigger_state (trigger, work_id)` replaces `(trigger, chain)`. A chain predicate is evaluated over the work item's members, with `touches` deploys included.

## 6. Triggers: order, late links, retractions

- **Order.** Each org's matcher consumes the tail in seq order, from a durable cursor row (`trigger_cursors (org, trigger, seq)`). At seq S the predicate is a pure function of the snapshot at S. Predicates may compare `occurredAt` between members ("deploy after merge"), but evaluation never runs in `occurredAt` order. Replaying from any cursor therefore produces the same transitions. This answers audit finding 3: an older deploy appended after a later merge is evaluated once, at its own seq, against everything committed before it.
- **Idempotency.** Fires are unique on `(trigger, event)` for event matchers and `(trigger, work_id, transition)` for work predicates. `transition` counts false→true flips in seq order, so a replay re-derives the same number and `on conflict do nothing` drops it. Measured: a late trusted link fired the 3 matching triggers (of 5) once, and the immediate replay fired 0.
- **Late trusted links** re-evaluate the work item they change, at the link's seq: 13.8 ms p95. **Inferred links** write their edge and re-evaluate nothing: 7.0 ms p95.
- **Retractions.** A retraction that turns `holds` false re-arms the trigger. Fires are never undone, because effects are external. The fire row keeps the link keys it relied on, so a later retraction can be shown against it.
- **Merges.** The survivor's state is the OR of both items' `holds`, with the larger transition count, so a merge alone never fires twice for the same work.
- **Jev version changes** never touch triggers, because triggers never follow inferred links.

## 7. Identity

- **Assertions.** OAuth-linked accounts and an exact match to a member's verified email are `verified` and auto-applied. Jev, display-name and email-hint proposals are `inferred` and appear as suggestions with evidence. Admin `confirmed`/`rejected` rows are sticky and reversible by a later decision.
- **Reads.** Normal reads join the `identities` projection `WHERE applied`. A cursor read folds `identity_log` as of `asOfSeq`, which costs 7.6 ms p95 against 7.7 ms for the projection. This is the fix for the auditor's remap-between-pages bug.
- **Forgetting a person** hard-deletes their `identity_log` and `identities` rows (the invariant-1 exception the plan already has), wipes the sealed fields of their events, and shreds evidence quotes through the source keys. Link rows don't hold names.
- **API for the dashboard people view (§7 additions):** `people.list` (people, linked actors with tier and source, and a suggestion count), `people.suggestions` (pending joins with evidence and confidence, measured at 0.3 ms p95), `people.decide` (confirm or reject a join), `people.unlink` and `people.merge` (re-point two `per_` ids through new assertions). All writes need `people:link`.

## 8. Jev in the architecture

**Where it runs.** The linker consumes the live tail per org, keeping its cursor in a row. Deterministic extraction (URLs, keys, closing words, branch, `thread_ts`, sha, session payload) writes `extracted` links straight away. Anything left ambiguous upserts one `link_jobs` row per (thread root or event, linker version), setting `dirty_seq` and pushing `due_at` back 2 minutes. A thread with 40 replies is therefore judged once per quiet period, not 40 times. Append latency doesn't change, because nothing is added to the append transaction.

**Jobs (invariant 7).** Workers claim due rows with `for update skip locked` and a 60-second lease. They retry with backoff, at most 5 attempts, then mark the row `skipped: judge_down`. The sweeper re-enqueues expired leases. The judgement writes its `link_log` rows and marks the job `done` with `done_seq` in one transaction, so a crash never double-writes. The unique index on (key, version, op, evidence hash) makes a rerun a no-op, while new evidence or a new version still writes. This is the fix for the auditor's "changed evidence emitted zero rows".

**Budget.** The `links` pool on `ledger.budgets (org, day, pool)` replaces the linking branch's in-process `Ref`, which let two parallel calls overshoot (audit finding `sc_afa886c4c79bd1f27afed8b077715e54e3fb35176a35eba54696b12e3d968e9e`). Reserve the worst case before the call, settle the actual cost after it:

```sql
UPDATE ledger.budgets SET reserved_usd = reserved_usd + $worst
WHERE org_id = $1 AND day = $2 AND pool = 'links' AND spent_usd + reserved_usd + $worst <= cap_usd
RETURNING 1;   -- no row: job becomes skipped(over_budget), deterministic links still land
```

`$worst` is the prompt token cap times the price, so concurrent workers can't pass the cap.

**Back-pressure.** Each org keeps at most 5,000 pending jobs. Beyond that, the oldest are marked `skipped: backlog`. A global circuit breaker opens after repeated 5xx responses or timeouts, and stops claiming for a minute. Deterministic links, reads and triggers carry on without Jev.

**While judgements are pending.** `work.get` and timeline groups return `pendingJudgements: n` (pending jobs on member roots), and the UI shows "linking…". Triggers never wait, because they don't follow inferred links. A close fires `avazal.work.closed` at once with the pending count. When the count reaches 0 after a close, the deriver appends `avazal.work.settled`, so a close-time check that needs suggestions matches `settled`.

**Version changes.** A new `linker_version` enqueues jobs for roots with inferred links inside the retention window. New rows supersede by key. Confidence is calibrated per judge model id and is not compared across versions. Drift is the human rejection rate per version, read from the decided rows. Backfill cost at 1M: 36k inferred links, which is 356 batches of 100 at 11 ms of database time (about 4 s), plus Jev calls (below).

**Sealed fields and disclosure.** The worker decrypts, in the ledger service only, the concise event (title plus the first 1,500 tokens of text) and up to 5 candidate titles. It sends them to `api.typesafe.ai`, then drops the plaintext. Only sealed quotes are stored. `docs/plans/trust.md:44` already notes that email content goes to typesafe.ai undisclosed, and ledger text has the same problem. AI linking is therefore a separate org setting next to the Slack writer, "Use AI to link related work (sends excerpts to typesafe.ai)". It needs an admin and is off until typesafe.ai is listed as a subprocessor. Deterministic linking is always on.

**Cost per 1k events.** The assumptions: 10% of events reach the judge, at about 2,500 input tokens per call (event plus 5 candidates), at $0.042 per 1M input tokens (`JEV_INPUT_USD_PER_MILLION` on the linking branch). That is 100 calls × 2,500 × $0.042/1M = **$0.0105 per 1k events**. At the plan's budget of 100 events per person per day, a 10-person org costs $0.01 a day, about $0.32 a month, and 100 orgs about $32 a month. A full 1M re-judge costs about 36k × $0.000105 ≈ $3.8. Output-token pricing isn't in the repo, so these are input-only. The default cap is $0.50 per org per day, 50× the expected spend. The linking thread owns the final dollar model; these storage-side numbers use its constants.

**Storage of evidence.** Measured synthetic rows are 580 bytes per `link_log` row with indexes. With three sealed quotes that rises to about 1.5 KB. At 150 machine link rows per 1k events, that is 0.2 MB per 1k events, against about 4 MB for the events themselves (+5%).

## 9. Confidence: decision 1

Every option stores the same fields: `tier`, a `confidence` calibrated per judge model, `linker_version` and evidence. The options differ only in how reads, work membership and triggers use them.

| | A. Tiers decide, confidence shown (recommended) | B. Per-org auto-accept bar | C. Weighted membership |
|---|---|---|---|
| Reads | Inferred links appear as suggestions with a band (high ≥0.85, medium ≥0.6) and the evidence quote. Confirming one makes it a bridge | Inferred links at or above the org's bar (e.g. 0.9) count as bridges for reads and show "auto-linked". Below it, as A | Every link counts, weighted by confidence |
| Work membership | Trusted tiers only | Trusted, plus inferred at or above the bar. Changing the bar re-derives membership (about 6 s per 1M events) | Probabilistic; no stable id |
| Triggers | Never inferred | Never inferred | Undefined |
| Storage | `edges.confidence` | Adds `link_policies (org, version, auto_accept, suggest_min)`, applied at read time | Weights on every edge and member |
| Risk | Missed groupings until someone confirms | A wrong auto-link merges work items, though it can be reversed by rejecting it | Not explainable, and timeline grouping and trigger keys become unstable |

**Recommendation: ship A, with B's policy table built and off.** Turn B on per org once the linking eval shows calibration holding on real traffic. C is rejected, because it is the "messy" outcome Charlie predicted.

## 10. Search

Measured at 1M, on a hot org of 448,962 events, with 2 readers × 25 rounds, idle and then with 2 writers appending 100-row batches every 100 ms. Times are p50 / p95 / max in ms.

| Option | Common ("checkout timeout") | Broad ("preview") | Low-df ("deploy", 6 hits) | Rare ("LDGA-41") | No match |
|---|---|---|---|---|---|
| Baseline (#1217), idle | 166 / 178 / 181 | 5 / 6 / 7 | 2 / 3 / 3 | 2 / 2 / 3 | 1 / 2 / 3 |
| Baseline, loaded | 190 / **208** / 214 | 5 / 8 / 10 | 4 / 6 / 7 | 2 / 6 / 8 | 2 / 3 / 5 |
| 30-day window, loaded | 166 / 173 / 178 | 5 / 5 / 9 | 3 / 5 / 9 | 2 / 4 / 4 | 2 / 3 / 3 |
| **Two-phase, idle** | 30 / 32 / 33 | 21 / 23 / 24 | 77 / 81 / 81 | 22 / 23 / 25 | 20 / 22 / 25 |
| **Two-phase, loaded** | 31 / 33 / 34 | 22 / 27 / 34 | 23 / **85** / 86 | 23 / 26 / 27 | 23 / 57 / 76 |
| Two-phase, tail forced, loaded | 177 / 223 / 231 | 307 / 332 / 336 | 33 / 88 / 89 | 22 / 26 / 28 | 23 / 67 / 73 |

**Shape.** The first phase reads the newest 2,000 org rows by `(occurred_at, id)` and keeps those that match. If fewer than 26 match, the tail runs the exact GIN match over older rows. Its sort expression is `occurred_at + interval '0'`, which rules out the ordered index walk that cost the auditor 2.76 s on a no-match term. The results are exactly newest-first.

**Remaining worst case.** A term common in old events but absent from the newest 2,000 forces the tail, and that is over budget: 223 ms (common) and 332 ms (broad). The tail therefore runs in a savepoint with `SET LOCAL statement_timeout = '150ms'`. On timeout it returns the head hits, `older: "truncated"` and a cursor bounded by `to`, and the agent or UI narrows by date. That bounds latency by construction; the time box itself is not yet measured. If the phase 9 load test shows more than 1% of searches truncated, or two-phase p95 over 200 ms, that is the §4 ClickHouse trigger.

The blind index stays, because sealing requires it. `fastupdate` stays on: turning it off didn't move search p95 and raised append p95 from 38 to 56 ms.

## 11. Live tail and snapshots

**Tail (audit finding 5).** For each subscriber:

1. `LISTEN ledger_tail` and wait for the acknowledgement.
2. Catch up: `seq > cursor AND seq <= watermark`, in seq order.
3. On any notification for the org, run catch-up again. The payload is only a wake.
4. Every 30 seconds, and on reconnect, run catch-up regardless (the durable drain).

Writers send `pg_notify` inside the seq transaction. `bench/data-model-tail.ts` runs the two-session interleaving. With replay-then-LISTEN, the commit landing in the gap was missed until the drain. With LISTEN-then-replay it was seen. Under 4 concurrent writers × 2,000 commits it lost 4 without a per-org commit-order lock and 0 with one, which is why every seq writer takes the watermark lock (§3).

**Snapshots (audit finding 2).** A cursor carries `asOfSeq`. Events filter `seq <= S`. Membership uses `seq <= S AND (until_seq IS NULL OR until_seq > S)`, edges use the same pattern, and identities fold the log at S. The bench remaps a work item and an identity between pages: the pinned page 2 is unchanged and the live page 2 changes. The edge ranges follow the membership pattern but were not measured separately.

## 12. Scenarios as rows

### Missed feedback at close (the `NOTES.md` case)

Subjects: ticket `linear:BIL-42`, PR `github:pr:acme/billing#6812`, Slack thread root `slack:T01/C07/1764849600.000100`, work item `work:wrk_3f9a`.

| seq | Table | Row |
|---:|---|---|
| 101 | events | `linear.issue.created` on BIL-42 |
| 102 | events | `avazal.work.opened` on `work:wrk_3f9a`, `data.anchor = linear:BIL-42` |
| 103 | work_members | (BIL-42, wrk_3f9a, part_of, via –, 103) |
| 110 | events, edges | `github.pull_request.opened` on PR 6812, ref `fixes → linear:BIL-42`, tier `verified` (signed payload), cluster |
| 111 | work_members | (PR 6812, wrk_3f9a, part_of, via k(PR→BIL-42), 111) |
| 120 | events | Slack root "Proration change, demo inside". The PR appears only in the video caption `data.files[0].title = "PR 6812 walkthrough"` |
| – | link_jobs | (thread root, linker@1/judge:jev-1.13.0, pending, dirty_seq 120). "PR 6812" has no repo, so extraction can't resolve it |
| 122 | events | Reply, ask 1: "can the invoice show the credit line?" |
| 125 | events | `github.push` on PR 6812: "show credit line" (last commit) |
| 131 | link_log, edges | (root → PR 6812, discusses, **inferred**, 0.86, judge, evidence [{eventId of 120, field `data.files[0].title`, quote}, {judge: {model, answer: 0.86}}]). Not a bridge, so the thread is a **suggestion** on wrk_3f9a, not a member |
| 140 | events | Reply, ask 2: "annual plans should round down". The job is dirty again (dirty_seq 140) |
| 141 | events | Reply, ask 3: "add a leap-year test" |
| 145 | link_log | Re-judge with new evidence (asks 2 and 3), same key, 0.88. The new evidence hash writes a row, which supersedes |
| 150 | events | `github.pull_request.merged` on PR 6812 |
| 152 | events | `linear.issue.updated` on BIL-42, status Done |
| 153 | events | `avazal.work.closed` on `work:wrk_3f9a` (body below) |

```json
{
  "type": "avazal.work.closed",
  "subject": "work:wrk_3f9a",
  "title": "BIL-42 Prorate annual upgrades",
  "refs": [{ "to": "linear:BIL-42", "rel": "closed_by" }],
  "data": {
    "workId": "wrk_3f9a",
    "asOfSeq": 153,
    "cause": "<event id of seq 152>",
    "anchors": [{ "subject": "linear:BIL-42", "state": "done" }, { "subject": "github:pr:acme/billing#6812", "state": "merged" }],
    "members": { "part_of": 2, "touches": 0 },
    "lastCommitAt": "<occurredAt of seq 125>",
    "suggestions": [{ "key": "<k2>", "from": "slack:T01/C07/1764849600.000100", "rel": "discusses", "confidence": 0.88, "eventsAfterLastCommit": 2 }],
    "pendingJudgements": 0
  }
}
```

A close-time check, not built in v1, matches `avazal.work.closed` (or `settled` when `pendingJudgements > 0`) where some suggestion or member has `eventsAfterLastCommit > 0`. It reads `work.get(wrk_3f9a, asOfSeq 153, suggestions: true)`, runs a fit check over the thread replies after `lastCommitAt` ("were these asks addressed by the merged change?"), and drafts a reply. Two properties of the model make this possible. First, the inferred link is kept and readable at close, even though it never bridges. Second, the close event carries enough to filter without reading. Had Jev been slow, the close would carry `pendingJudgements: 1`, and `avazal.work.settled` would follow once the link landed. Under option B with a bar of 0.85, the thread would be a `part_of` member from seq 131.

### Multi-PR work item and a deploy that ships several

| seq | Table | Row |
|---:|---|---|
| 201–203 | events, work_members | `linear:ENG-7` created; `avazal.work.opened` wrk_B; (ENG-7, wrk_B, part_of) |
| 210 | events | PR #10 opened, title "Refs ENG-7" (no signed closing word) |
| 212 | link_log, edges | (PR #10 opened event → ENG-7, refs, **extracted**, 1.0, title-key); bridge |
| 213 | work_members | (PR #10, wrk_B, part_of, via k212) |
| 215–216 | events, edges, work_members | PR #11 opened, "Fixes ENG-7", `fixes` **verified**; (PR #11, wrk_B, part_of) |
| 220–222 | events, work_members | PR #20 (another team, no ticket); `avazal.work.opened` wrk_C anchored on PR #20 |
| 230–232 | events | PRs #10, #11 and #20 merged; `merged_as → commit:<sha>`, verified |
| 240 | events, edges | `github.deployment.succeeded` on `github:deploy:acme/app/9001`, `contains → commit:<sha_x>`, verified |
| 241–243 | link_log, edges | deploy → PR #10, #11 and #20, `ships`, **extracted** (sha method), shared class |
| 244 | work_members | (deploy, wrk_B, touches), (deploy, wrk_C, touches). wrk_B and wrk_C stay separate |
| 244 | trigger_state, fires | "Tell the customer when their P0 ticket ships" holds on wrk_B (a touches deploy succeeded and a part_of P0 ticket): fire (trg, wrk_B, 1, cause_seq 244). wrk_C has no ticket, so it stays false |
| 250–251 | events | ENG-7 Done; `avazal.work.closed` wrk_B |
| 260 | events, … | A redeploy ships PR #10 again: `holds` is already true, so there is no second fire |
| 270 | link_log, edges, work_members | A human rejects PR #10 → ENG-7. PR #10's range closes; `avazal.work.split` and `avazal.work.opened` wrk_D (anchor PR #10); (PR #10, wrk_D, part_of); (deploy, wrk_D, touches) |

## 13. Measured against the plan's §4 targets (1M, PostgreSQL 18.3, 128 MB shared buffers)

| Read or write | Target | #1217 spike | This model (p50 / p95 ms) |
|---|---|---|---|
| Person timeline, today | < 20 ms | 6.6 (subjects) | Work-grouped page 1 9.4 / 9.9; page 2 9.2 / 9.7 |
| Chain / work item | < 50 ms | 4.8 | Chain over `edges` 5.1 / 5.9; `work.get` 2.8 / 4.1 |
| Search, common term, 2 readers + writers | < 200 ms | 222 (203 in audit rerun) | Two-phase worst case 23 / 85 |
| Append 100 events | – | – | With edges 20.7 / 40.4 (refs 29.8 / 68.2) |
| Append 100 with 2 writers / + linker | – | – | 44.2 / 55.8 → 52.0 / 64.7 |
| Link log append 100 | – | – | 7.8 / 11.1 |
| Late trusted link → trigger | – | – | 10.3 / 13.8, fires once, replay 0 |
| Work merge | – | – | 2.1 / 3.5 |
| Identity read: hard map / projection / log as-of | – | – | 7.0 / 7.7 / 7.6 (p95) |
| Rebuild all projections | – | – | ~11 s |
| Link precision (nodes, trusted bridges) | – | 99.08% | 98.98%, recall 100%; triggers 100% / 100% |

**Not measured.**

- 10M: the seed was still running when this was written.
- Real Jev latency and quality: the linking thread owns those calls, and no Jev key was needed for storage.
- The search time box, and edge as-of ranges (the same pattern as membership, which was measured).
- Retention vacuum on the logs, many-org concurrency beyond one hot org, and extraction or identity quality on real payloads.

The synthetic data is 15%/75% per-mille shares of Slack events with inferred `discusses` links across two judge versions, 2% human decisions, and identity proposals by name collision. It is not a model of real traffic.

## 14. Changes to `docs/ledger/plan.md`

| Section | Change |
|---|---|
| §2 parts | "Links" becomes envelope refs at append plus an async linker writing link assertions. Add a "Work items" part. Add a Linker → Jev box after the store in the diagram, fed by the tail |
| §2 inv. 1 | Logs are insert-only. Projections (`edges`, `work_members`, `identities`, `trigger_state`) are derived and keep history as closed seq ranges |
| §2 inv. 3 | One `ledger.seq` for events, link and identity rows, and membership. Every seq writer takes the org watermark lock, so seq order is commit order per org |
| §2 inv. 6 | "…per trigger and event or work-item transition" |
| §2 inv. 8 | Tiers `verified / asserted / extracted / inferred / confirmed / rejected`, with confidence on inferred. Remove `derived` |
| §3 | Reserve the `work:` subject namespace for the ledger. Stored refs carry `tier` |
| §4 | Table: timeline row reads "grouped by work item"; chain row becomes "work item: membership plus `edges`"; search row becomes "recent 2,000 then exact GIN tail, 150 ms time box". Retention: logs follow event retention. Forgetting: evidence quotes sealed by source key; identity rows deleted |
| §5 | Remove parsing text into refs at intake. Add the AI linking setting beside the Slack writer, admin-only and off until the typesafe.ai disclosure |
| §6 | Rewrite around `identity_log`/`identities` (§7 here), `link_log`/`edges` (§4) and the linker (deterministic, then Jev). The tier table replaces the basis table |
| §7 | `timeline` returns work-item groups; `chain` becomes `work` (`work.get`); add `people.list/suggestions/decide/unlink/merge` and `links.decide`; `detailed` refs carry tier and confidence in every read; `asOfSeq` covers identities, links and membership; the live tail becomes LISTEN → catch-up → wake → 30 s drain |
| §8 | `trigger_state (trigger, work_id)`; evaluation in seq order from a cursor row; fires unique `(trigger, work_id, transition)`; inferred links never followed; `avazal.work.*` matchable; merge ORs state |
| §10 | New services: `LinkStore` (port, SQL only in its Postgres layer, covered by the SQL boundary test), `Linker` job runner, `LinkJudge` (thin HTTP client), the `links` budget pool |
| §12 | Phase 3: `edges`, `link_log`, `work_*`, one seq. Phase 4: deterministic linker and work deriver. New PR after phase 5: Jev linker behind the setting. Phase 6: triggers over work items. Tests: tail interleaving (`data-model-tail.ts` as a Postgres test), snapshot remap, concurrent budget reserve |
| §13 | Launch gates: the tail test loses 0; the snapshot test passes; two-phase search p95 < 200 ms in the load test |
| §15 / §16 | Record the decisions in §2 here; add the open decisions below |

## 15. Open decisions for Charlie

1. **Confidence (decision 1).** A: tiers decide and confidence is shown. B: per-org auto-accept bar. C: weighted. *Default: A, with B built and off.*
2. **AI linking setting.** Off until typesafe.ai is disclosed as a subprocessor, then admin opt-in; or on by default once disclosed. *Default: off, admin opt-in.*
3. **Identity auto-apply.** Verified only, or also high-confidence Jev. *Default: verified only.*
4. **Work close rule.** Ticket done, else all PRs merged or closed; `settled` follows pending judgements. *Default: as stated.*
5. **Search worst case.** A 150 ms time box with "search older", or always exact (up to about 330 ms on broad historic terms). *Default: time box.*
6. **Linking budget.** $0.50 per org per day, about 50× the expected spend. *Default: $0.50.*
7. **MCP tool rename.** `chain` becomes `work`. *Default: rename before launch, since nothing depends on it yet.*

## Reproduce

```sh
cd packages/ledger
LEDGER_SEARCH_KEY=ledger-synthetic-fixtures-only LEDGER_EVENTS=1000000 bun bench/seed.ts
LEDGER_SEARCH_KEY=ledger-synthetic-fixtures-only LEDGER_EVENTS=1000000 LEDGER_DM_BUILD=true bun run bench:data-model
bun run bench:data-model-tail
```

`LEDGER_DM_SECTIONS` picks `links,reads,trigger,search`. `bun run seed:stream` streams batches for 10M seeds.
