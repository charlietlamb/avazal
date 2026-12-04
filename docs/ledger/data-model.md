# Ledger data model v2: links, work items, identity, Jev, search

This proposal turns Charlie's linking decisions into concrete Postgres tables, measured at 1M events. It is stacked on the server spike (#1217, `a6dd6e7`) and does not change `packages/ledger/src`. Numbers marked *measured* come from the bench files named beside them; numbers marked *estimate* are arithmetic on measured inputs and have not been run. Everything here was prototyped in a `ledger_dm` bench schema (`packages/ledger/bench/data-model-schema.sql`) over the #1217 `ledger` schema. Results are in `bench/results/data-model-1m.json` and `data-model-tail.json`.

The decisions it builds on: group into work items (decided); deterministic first with Jev for the rest, around a long-running anchor (decided); Jev proposes identity joins that a dashboard confirms (decided); how uncertain links are scored and used (open, §9).

## 1. The changes

1. **Links become an append-only assertion log with a current-view projection.** `ledger.link_log` records who asserted each link, with tier, confidence, evidence and linker version. `ledger.edges` is the current view, written in the same transaction, and replaces `ledger.refs`. A write is skipped only when it matches the key's latest row, so a link the same linker version retracted can come back.
2. **One tier enum for every edge, and `derived` goes.** The tiers are `verified | asserted | extracted | inferred | confirmed | rejected`. Text is no longer parsed in the append transaction. The async linker writes `extracted` links, and bare URLs or keys in free text become `mentions`, which give context but never bridge.
3. **Work items are first-class and persisted.** `ledger.work_items` and `ledger.work_members` hold them. On a merge the item with the earliest anchor keeps its id and the other records `merged_into`. Lifecycle changes are ledger events on `work:wrk_…`, so history replays. Timeline groups by work item, and trigger state keys on `(trigger, work_id)`.
4. **Every read and every trigger uses the same state.** Chain, `work.get`, timeline, search's `detailed` refs and the matcher all read `edges` and `work_members` at one `asOfSeq`. There is no separate projection for native reads to diverge from (the scenario lab's 3/16 native vs 14/16 projected chains).
5. **One seq, one lock, snapshots that cover everything.** Events, link rows, identity rows, membership changes and fires share one sequence, under the per-org watermark lock. A cursor's `asOfSeq` therefore pins identities, links and membership as well as events.
6. **Identity becomes join assertions.** `ledger.identity_log` plus an `identities` projection replace the hard map. Verified joins apply automatically, Jev joins are suggestions, and admin decisions are sticky.
7. **Jev runs as row-state jobs off the live tail,** never in the append transaction. Its cost is held by a Postgres budget reserved atomically, one job per dirty thread root, and dedupe against the key's latest row. A Jev outage skips jobs; it never retracts links.
8. **Triggers fire once per cause.** Fires are unique on `(trigger, work_id, cause)`, where the cause is the link key or event that made the predicate true. Retracting that cause appends one compensation event; it never undoes the fire.
9. **Search reads the newest 2,000 rows first and runs a time-boxed exact search only when that misses.** In normal traffic the worst p95 in our 10M run was 35 ms, against 29 s for today's query.
10. **The live tail runs LISTEN first, then catch-up from seq, then a periodic drain.** This fixes the plan's replay-before-LISTEN gap.

**Spike status.** These are designs proved at spike level, not implementations. In particular:

- **One sequence is a design.** Production `ledger.events` keeps its own sequence. The spike adds a separate `ledger_dm.seq`, seeded from `max(events.seq)`, for link and identity rows. The tail bench (`data-model-tail.ts`) tests the lock principle on a `bigserial` table with an advisory lock, not on `ledger.events`. The throughput bench takes the real `ledger.watermarks` row lock but only appends in rolled-back transactions.
- **Triggers:** the bench covers fire and compensation rows and their replays. It does not append `avazal.trigger.compensated` and has no durable matcher cursor.
- **Open for implementation (Sol's store findings):** search results don't carry ref tier/basis yet, because production `event-row.ts` lacks it and the search bench compares ids only (finding 4). Seq-order matcher evaluation is specified but not regression-tested under a durable cursor (finding 3). Identity remap paging has a combined spike probe over `ledger_dm`, but nothing in the native store (finding 2).

## 2. Decision table

| Choice | Recommended | Rejected and why | Evidence (1M) |
|---|---|---|---|
| Link storage | Append-only `link_log` plus a same-transaction `edges` projection | A view folding the log on every read: each chain hop would have to reduce the log. Read-time from `events.body` refs: can't hold retractions, human decisions or linker output | Log plus projection append of 100 links: 11.1 ms p95. Chain over `edges`: 5.9 ms p95, against 6.2 ms over `refs` |
| Link dedupe | No machine-unique index: `link_log` is unique on `(org, seq)` only. A write is skipped when it equals the key's latest row from the same author class (machine or human) on op, tier, confidence, version and evidence hash | Unique `(org, key, version, op)` (the first draft and the linker pin): the same version can never re-assert after a retract or change its confidence, so a link lost in a Jev outage never returns (audit H8). Adding the evidence hash to that index still blocks re-assert with unchanged evidence | Assert, rerun, retract, re-assert, confidence change, human reject, machine behind human, rerun: logged 1, 0, 1, 1, 1, 1, 1, 0. The human `rejected` edge stays current throughout |
| Envelope refs | Written to `edges` in the append transaction (tier `verified`/`asserted`) | Keeping `ledger.refs` beside `edges`: two read paths with diverging labels (audit finding 4) | Append 100: 40.4 ms p95 with edges, 68.2 ms with refs (same work, within noise) |
| Parsed text | The async linker writes `extracted`. Bare URLs and keys in free text are `mentions` | Parsing at append as `derived` bridges: the decoy "was X fixed by <url>?" joins every chain | Node precision 90.5% if parsed text bridges, 98.98% with `mentions` (spike trusted baseline: 99.08%) |
| Sequence | One `ledger.seq` for events, links, identity and membership, taken under the org watermark lock. The linker writes one batch per tail catch-up, never one transaction per event | Per-table sequences with a composite cursor: three watermarks on every read and cursor. Timestamps: not commit-ordered. A per-event linker under the lock: it starves | Saturated hot org, 2 writers: 3,620 events/s alone, 2,825 ingested with a batched linker that fell 14,200 events behind in 10 s (−22%, not fully linked throughput); 4 writers: 3,606 → 3,254 (−10%). A per-event linker managed 13–25 link rows/s (§3) |
| Membership and edge history | Validity ranges (`seq`, `until_seq`) on `work_members` and `edges`, with partial indexes on current rows and separate small ones on closed rows | Delete and reinsert: a page 2 changes under a cursor (audit finding 2). Membership events only: rebuild on every read | Merge remap: 3.5 ms p95. After a remap, the pinned page 2 is byte-identical and the live page changes. After a human rejects the root's bridges, the chain pinned at the old seq is unchanged and the live chain changes |
| Identity | `identity_log` plus `identities` projection. Cursor reads fold the log as of seq | Hard `identities` map: no proposals, no reversal, no as-of | Person timeline p95: hard map 7.0, projection 7.7, log as-of 7.6 ms |
| Work ids | Persisted rows, assigned once from the first anchor (`wrk_` + hash of org and anchor subject). On a merge the earliest anchor (lowest seq) survives and the other gets `merged_into`. The deriver reads persisted `edges` and `work_members`, never a context window | Ids recomputed from whatever window the linker sees (linker pin): ids drift run to run, about 12% under 500-event paging in audit H5. Always keeping the ticket's id: a rebuild then disagrees with incremental derivation whenever the PR came first | Rebuild vs incremental at batches of 500, 5,000 and all: 0 of 123,757 subjects differ. A context-window deriver: 0.4% (500) and 0.06% (5,000) on the fixture, 99% and 81% on a synthetic stream of long-running work with links arriving up to 20k events late |
| Trigger key | State per `(trigger, work_id)`, evaluated in seq order. Fires unique on `(trigger, work_id, cause, op)`, with op `fire` or `compensate` | `(trigger, chain)`: there is no chain id and chains split across pages (spikes Q5). Transition counts: a link that flaps (retract, then re-assert) fires twice | Late trusted link fires 3 of 5 triggers, replay 0, retraction 3 compensations, re-assert of the same key 0, replay 0 |
| Inferred links | Suggestions with confidence. Never a bridge, never a trigger path (option A, §9) | Probabilistic membership (option C) | Inferred-link write with no re-evaluation: 7.0 ms p95 |
| Search | Two-step: the newest 2,000 rows first; only on a miss, an exact GIN tail older than the head's boundary, under a time box, gated in application code | One-statement two-phase (the gate fails at 10M: 357 ms p95, and 0 of 6 hits on old terms), 30-day window (−15% only), expanding windows (unstable p95), GIN `fastupdate=off` (no read gain, append +47%), tsvector/trigram (plaintext index breaks sealing), per-term frequency stats (write amplification, leaks term frequency), per-org partitions (the hot org is 45% of events) | Worst p95 over idle and loaded, one run each: 31 ms at 1M (loaded rare), 35 ms at 10M (idle rare); exact baseline 183 ms and 29.3 s. Same ids as exact in every complete result. Auditor reruns at 1M: 35 / 34 ms idle / loaded against 185 ms (Opus), 14 ms against 158 ms (Sol) |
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
  PRIMARY KEY (org_id, seq)                       -- no other uniqueness: dedupe compares with the key's latest row
);
CREATE INDEX link_log_key ON ledger.link_log (org_id, key, seq DESC);

CREATE TABLE ledger.edges (                       -- replaces ledger.refs
  org_id text NOT NULL, key bytea NOT NULL,
  from_ref text COLLATE "C" NOT NULL, to_ref text COLLATE "C" NOT NULL,
  rel text NOT NULL,
  rel_class text NOT NULL CHECK (rel_class IN ('cluster', 'shared', 'context')),
  tier text NOT NULL CHECK (tier IN ('verified', 'asserted', 'extracted', 'inferred', 'confirmed', 'rejected')),
  confidence real NOT NULL,
  version text NOT NULL, evidence_hash bytea NOT NULL,   -- 'envelope' for append-time refs
  seq bigint NOT NULL, until_seq bigint,
  PRIMARY KEY (org_id, key, seq)
);
CREATE UNIQUE INDEX edges_current ON ledger.edges (org_id, key) WHERE until_seq IS NULL;
CREATE INDEX edges_from ON ledger.edges (org_id, from_ref) WHERE until_seq IS NULL;
CREATE INDEX edges_to ON ledger.edges (org_id, to_ref) WHERE until_seq IS NULL;
CREATE INDEX edges_from_closed ON ledger.edges (org_id, from_ref) WHERE until_seq IS NOT NULL;
CREATE INDEX edges_to_closed ON ledger.edges (org_id, to_ref) WHERE until_seq IS NOT NULL;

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
  holds boolean NOT NULL, seq bigint NOT NULL,
  PRIMARY KEY (org_id, trigger_id, work_id)
);
CREATE TABLE ledger.fires (
  org_id text NOT NULL, trigger_id text NOT NULL, work_id text COLLATE "C" NOT NULL,
  cause text COLLATE "C" NOT NULL,                -- link key (hex) or event id that made the predicate hold
  op text NOT NULL CHECK (op IN ('fire', 'compensate')),
  cause_seq bigint NOT NULL, seq bigint NOT NULL DEFAULT nextval('ledger.seq'),
  PRIMARY KEY (org_id, trigger_id, work_id, cause, op)
);                                                -- event-only matchers use work_id = event subject
```

**Write rules.** Every writer that takes a seq first locks `ledger.watermarks` for the org, then calls `nextval`, then sets the watermark in the same transaction. That covers append, the linker, identity decisions, membership changes and lifecycle events. Within an org, seq order is then commit order, which the tail and snapshots rely on. The `edges` upsert applies the sticky-human rule: a machine row never replaces a current `confirmed` or `rejected` edge, though it is still logged. A change closes the current row (`until_seq`) and inserts the new one.

**Lock cost (audit M9).** *Measured* at 1M (`bench/results/data-model-1m-search-throughput.json`, `bench/data-model-throughput.ts`): writers append 100-event batches back to back for 10 s on the hot org, and a linker writes 1.28 link rows per ingested event under the same watermark lock. Every transaction rolls back, so the table doesn't grow between variants.

| Writers | Linker | Events/s | Link rows/s | Append 100 p50 / p95 ms |
|---:|---|---:|---:|---|
| 2 | none | 3,620 | – | 48 / 66 |
| 2 | batched (128 rows per 100 events) | 2,825 | 1,808 | 63 / 85 |
| 2 | one transaction per event | 3,412 | 25 | 51 / 67 |
| 4 | none | 3,606 | – | 104 / 124 |
| 4 | batched | 3,254 | 1,025 | 115 / 136 |
| 4 | one transaction per event | 3,240 | 13 | 116 / 141 |

"Events/s" is ingest throughput, not fully linked throughput: after 10 s the batched linker was 14,200 events behind with 2 writers and 24,800 with 4. The ceiling on this box is about 3.6k events/s per org, set by the lock rather than the writer count. A batched linker costs 10–22% of ingest, not the ~50% the audit estimated. A per-event linker barely runs, because each of its transactions queues behind the ingest batches. So the linker writes one batch per catch-up, sized to its backlog. Under sustained saturation even the batched linker falls behind (1.0–1.8k rows/s against 4.6k needed). *Estimate:* the plan's volume budget is orders of magnitude below saturation, so the lag only shows during bulk backfills, which should run in larger batches. A bare watermark commit costs 0.6 / 2.1 ms (p50/p95).

**Bridge rule.** A bridge is `rel_class <> 'context' AND tier IN ('verified', 'asserted', 'extracted', 'confirmed')`. It is computed at read time, so changing the confidence policy (§9) never rewrites rows. Relation classes come from the linker contract (`link-record.md`): `cluster` merges work items, `shared` (`ships`, `contains`) attaches without merging, and `context` (`mentions`) never bridges.

**Rebuild.** The projections are rebuildable from `events.body` refs, `link_log` and `identity_log`. At 1M across all orgs: edges from envelope refs 4.3 s, edges from the log 0.6 s, work items and members 5.8 s, identities under 0.1 s, about 11 s in total.

## 4. Links as assertions

- **Invariant 1 holds for the logs.** `link_log` and `identity_log` are insert-only. The projections (`edges`, `work_members`, `identities`, `trigger_state`) are derived state and may be updated, but the history they need for snapshots is kept as closed ranges, not overwrites.
- **Invariant 8 becomes the tier enum.** Every read that returns a ref returns `{ to, rel, tier, confidence? }` from `edges`: `timeline`, `work`, search's `detailed` format and agent context. There is one source, so the labels can't drift between reads (audit finding 4). Confidence is returned only for `inferred`.
- **Retraction and supersession.** The latest row per key, by seq, wins. A linker `retract` withdraws its own assertion, and the same version may assert the key again later. Human rows win over machine rows whatever their seq. A new linker version supersedes by key, so old rows stay for audit.
- **Dedupe.** `link_log` has no uniqueness beyond `(org, seq)`. The writer skips a row only when it equals the key's latest row from the same author class (machine or human) on op, tier, confidence, version and evidence hash, read through `link_log_key`. A rerun therefore writes nothing, while a re-assert after a retract, a confidence change or new evidence each write one row. A machine row behind a human decision is logged but not projected.
- **Jev outages never retract.** A job that can't reach Jev is marked `skipped: judge_down` and its existing inferred links stay as they are. Only a judgement that answers "no" retracts. This is the other half of audit H8: with the earlier unique index, a link retracted during an outage could never return.
- **Evidence.** Up to 20 items: `{ eventId, field, quote ≤200 chars, features, judge: { model, answer } }`. Quotes are sealed under the evidence event's source key scope, so removing a source shreds them.
- **Measured cost.** Appending 100 links to the log and projection, with the watermark update, takes 7.8 / 11.1 ms (p50/p95). The chain walk over `edges` is 5.1 / 5.9 ms, against 4.9 / 6.2 ms over `refs`, within the 50 ms target. At 1M, `edges` holds 187k rows and 74 MB, about the same as `refs` (73–95 MB). The log holds 36k synthetic rows in 21 MB.

## 5. Work items

**Identity.** `wrk_` plus a hash of the org and the first anchor subject, the ticket or PR with the lowest seq. Ids are persisted in `work_items` when the item opens and never recomputed from a window of events. Because the rule depends only on persisted state and seq order, a replay or rebuild gives the same ids, and a split re-forms the old id. The bench derives work ids incrementally at batches of 500, 5,000 and the whole stream, and with the set-based rebuild: all four agree on all 123,757 anchor subjects at 1M. A deriver that only sees its current window, like the linker pin in audit H5, moved 0.4% of subjects at 500-event windows on the fixture, and 99% on a synthetic stream of 5,000 tickets whose PR links arrive up to 20,000 events after the anchors. The linker therefore emits links, not work ids, and the work deriver is the only writer of `work_items`.

**Creation, deterministic first.** The work deriver consumes the live tail after the linker. A component of subjects joined by trusted `cluster` bridges gets a work item once it contains a ticket or PR. A Slack thread with no anchor stays an ungrouped subject in timeline until a trusted link attaches it, and Jev suggestions don't attach it (§9).

**Membership.** Members are subjects, not events: every event on a member subject belongs to the work item, so a new reply needs no new row. `part_of` is exclusive and comes from `cluster` bridges. `touches` is shared and comes from `shared` bridges, so one deploy touches every work item it ships without merging them. `via_key` names the edge that put the subject there.

**Lifecycle as events.** `avazal.work.opened|closed|reopened|merged|split|settled` are appended on subject `work:wrk_…` from the org's built-in `ledger` source. Triggers can match them; they are not filtered like agent-run output.

- Close: when the ticket anchor reaches a done state. With no ticket, when every `part_of` PR is merged or closed.
- Reopen: when the ticket reopens or a trusted `part_of` open PR attaches.
- Merge: when a trusted cluster link joins two items. The older item (lower anchor seq) survives, and the younger becomes `merged` with `merged_into` set and appends `avazal.work.merged`. Its members' ranges close and reopen under the survivor: 3.5 ms p95 per merge. Reads that resolve a merged id follow `merged_into`.
- Split: when a cluster link is retracted or rejected. Components are re-derived, and each keeps or regains the id of its own first anchor.

**Reads.** `work.get` takes an event id, subject or work id and resolves it to the work item. It returns the members, their events in time order (500 at most), refs with tier, and suggestions (inferred edges touching members, with confidence): 4.1 ms p95 over 50 sampled items and 2.1 ms on a fixture chain. A shared-only subject such as a deploy returns the work items it touches. The `chain` walk remains internally, to derive membership and provenance.

**Timeline (spikes Q5 resolved).** A person's timeline groups touched subjects by `part_of` work item, ungrouped subjects stand alone, and it pages by `(last_at, group_id)` at `asOfSeq`. A group can no longer split across pages. At 1M, 26 groups per page (14 of them work items) and 0 duplicates across pages. Page 1 / page 2 p95: 9.9 / 9.7 ms for today against a 20 ms target, and 61 / 62 ms for a week.

**Triggers.** `trigger_state (trigger, work_id)` replaces `(trigger, chain)`. A chain predicate is evaluated over the work item's members, with `touches` deploys included.

## 6. Triggers: order, late links, retractions

- **Order.** Each org's matcher consumes the tail in seq order, from a durable cursor row (`trigger_cursors (org, trigger, seq)`). At seq S the predicate is a pure function of the snapshot at S. Predicates may compare `occurredAt` between members ("deploy after merge"), but evaluation never runs in `occurredAt` order. Replaying from any cursor therefore produces the same transitions. This answers audit finding 3: an older deploy appended after a later merge is evaluated once, at its own seq, against everything committed before it.
- **Idempotency.** A fire is keyed `(trigger, work_id, cause, op)`. The cause is the link key or event id whose arrival turned `holds` from false to true; event-only matchers use the event's subject as `work_id`. A replay finds the same cause and `on conflict do nothing` drops it. A link that flaps (retract, then re-assert) brings back the same key, so it can't fire twice. A different deploy or link is a new cause and fires again, which is the intended behaviour for "every time it ships".
- **Retractions compensate.** Fires are never undone, because effects are external. When retracting a fire's cause turns `holds` false, the matcher writes a `compensate` row for that fire and appends `avazal.trigger.compensated { triggerId, fireSeq, cause }` on the work subject, so a follow-up trigger or the UI can act on it. Measured at 1M in one rolled-back sequence: the late trusted link fired 3 of 5 triggers, replay fired 0, the retraction wrote 3 compensations, its replay 0, re-asserting the same key fired 0, and its replay 0. The bench writes the `fires` rows only; appending `avazal.trigger.compensated` and the durable `trigger_cursors` row are not built.
- **Late trusted links** re-evaluate the work item they change, at the link's seq. **Inferred links** write their edge and re-evaluate nothing. Timings are in §13.
- **Merges.** The survivor's `holds` is the OR of both items', and fires stay keyed by cause, so a merge alone never fires twice for the same cause.
- **Jev version changes** never touch triggers, because triggers never follow inferred links.

## 7. Identity

- **Assertions.** OAuth-linked accounts and an exact match to a member's verified email are `verified` and auto-applied. Jev, display-name and email-hint proposals are `inferred` and appear as suggestions with evidence. Admin `confirmed`/`rejected` rows are sticky and reversible by a later decision.
- **Reads.** Normal reads join the `identities` projection `WHERE applied`. A cursor read folds `identity_log` as of `asOfSeq`, which costs 7.6 ms p95 against 7.7 ms for the projection. This is the fix for the auditor's remap-between-pages bug.
- **Forgetting a person** hard-deletes their `identity_log` and `identities` rows (the invariant-1 exception the plan already has), wipes the sealed fields of their events, and shreds evidence quotes through the source keys. Link rows don't hold names.
- **API for the dashboard people view (§7 additions):** `people.list` (people, linked actors with tier and source, and a suggestion count), `people.suggestions` (pending joins with evidence and confidence, measured at 0.3 ms p95), `people.decide` (confirm or reject a join), `people.unlink` and `people.merge` (re-point two `per_` ids through new assertions). All writes need `people:link`.

## 8. Jev in the architecture

**Where it runs.** The linker consumes the live tail per org, keeping its cursor in a row. Deterministic extraction (URLs, keys, closing words, branch, `thread_ts`, sha, session payload) writes `extracted` links straight away. Anything left ambiguous upserts one `link_jobs` row per (thread root or event, linker version), setting `dirty_seq` and pushing `due_at` back 2 minutes. A thread with 40 replies is therefore judged once per quiet period, not 40 times. Append latency doesn't change, because nothing is added to the append transaction.

**Jobs (invariant 7).** Workers claim due rows with `for update skip locked` and a 60-second lease. They retry with backoff, at most 5 attempts, then mark the row `skipped: judge_down`. The sweeper re-enqueues expired leases. The judgement writes its `link_log` rows and marks the job `done` with `done_seq` in one transaction, so a crash never double-writes. Dedupe against the key's latest row (§4) makes a rerun a no-op, while new evidence, a new confidence or a new version still writes. This is the fix for the auditor's "changed evidence emitted zero rows".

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

**Cost per 1k events.** TypeSafe lists $0.042 per 1M input tokens, with output free and no charge for failed requests. The scenario lab's real Jev 1.13.0 run (#1219) made 28 calls for 15,612 input tokens, about 560 per call. Storage keeps that bounded with three rules. Only events left ambiguous after extraction and scoring make a job. Jobs are per thread root per quiet period, not per event. A rerun with the same evidence is deduped before dispatch. With 10% of events reaching the judge, that is 100 calls × 560 tokens × $0.042/1M = **$0.0024 per 1k events**. At the plan's 100 events per person per day, a 10-person org costs about $0.07 a month. The lab's "every event eligible" worst case is $0.011 per 1k events, still under $2 a month for a 5k-events-a-day org. A full 1M re-judge after a version change is 36k jobs ≈ $0.85. The default cap stays at $0.50 per org per day. That is about 200× the expected spend, so it only stops runaway loops; reservations use the 65,536-token request cap the lab's guard uses. The linking thread owns the final dollar model.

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

**Recommended shape: two-step search** (`two-step` in `bench/data-model-search.ts`).

1. **Head.** One statement reads the newest 2,000 org rows by `(occurred_at, id)`, keeps those that match, and returns the oldest scanned row as a boundary.
2. **Tail, only if the head has fewer than 26 hits** and the org has more than 2,000 rows. The decision is made in application code, not inside one SQL statement. The tail materialises the exact GIN match first, then filters to rows older than the boundary by `(occurred_at, id)`, checks source visibility, and sorts. Its limit is `26 − head hits`, and it runs under `SET LOCAL statement_timeout = '120ms'`.
3. **On timeout** the read returns the head's hits, `older: "truncated"` and a cursor bounded by `to`. The agent or UI narrows by date. Results are exactly newest-first in every case, and a truncated result is a prefix of the exact one.

All numbers below are *measured*, on 2 concurrent readers, idle and then with 2 writers appending 100-row batches every 100 ms. Cells are p50 / p95 / max in ms. Each result's top 25 ids are compared with one exact baseline read per query taken outside the timed loop.

*1M*, hot org 448,962 events, 50 samples per cell (`bench/results/data-model-1m-audit.json`, baseline from `data-model-1m-search-throughput.json`):

| Option | Common ("checkout timeout") | Broad ("preview") | Low-df ("deploy", 6 hits) | Rare ("LDGA-41") | No match |
|---|---|---|---|---|---|
| Baseline (#1217), idle | 160 / 173 / 175 | 3 / 6 / 6 | 2 / 3 / 5 | 2 / 3 / 4 | 1 / 2 / 2 |
| Baseline, loaded | 150 / 183 / 185 | 4 / 9 / 10 | 2 / 6 / 6 | 2 / 3 / 6 | 1 / 5 / 8 |
| **Two-step, idle** | 22 / 26 / 29 | 21 / 26 / 28 | 24 / 28 / 30 | 24 / 27 / 32 | 24 / 27 / 29 |
| **Two-step, loaded** | 22 / 25 / 26 | 21 / 26 / 40 | 24 / 31 / 33 | 25 / 30 / 43 | 24 / 30 / 32 |
| Two-step, tail forced, loaded | 144 / 148 / 155 (50 of 50 truncated) | 145 / 149 / 155 (50 of 50 truncated) | 28 / 37 / 40 | 25 / 30 / 33 | 24 / 30 / 31 |

*10M*, hot org 4,496,932 events, 10 samples per cell (`bench/results/data-model-10m-search.json`). The 10M baseline, 10 samples per cell from `data-model-10m-search-two-phase.json`: common 26.5 s idle and 29.3 s loaded, broad 21 / 54 ms, low-df 57 / 48 ms, rare 5 / 3 ms, no match 24 / 18 ms (p95).

| Option | Common | Broad | Low-df | Rare | No match |
|---|---|---|---|---|---|
| **Two-step, idle** | 22 / 28 / 28 | 22 / 25 / 25 | 24 / 28 / 28 | 25 / 35 / 35 | 27 / 30 / 30 |
| **Two-step, loaded** | 22 / 24 / 24 | 22 / 33 / 33 | 25 / 27 / 27 | 25 / 30 / 30 | 25 / 33 / 33 |
| Two-step, tail forced, loaded | 146 / 151 / 151 (10 of 10 truncated) | 195 / 206 / 206 (10 of 10 truncated) | 25 / 29 / 29 | 24 / 27 / 27 | 25 / 28 / 28 |

Every complete result returned the same ids as the exact baseline, and every truncated result was a prefix of it.

**Verdict.** In normal traffic the two-step search meets the 200 ms target with wide margin at both sizes: in this single run per size, the worst p95 was 31 ms at 1M (loaded, rare) and 35 ms at 10M (idle, rare; the worst loaded cell was 33 ms, no-match and broad), against a 29 s baseline at 10M. The auditors' 1M reruns measured 35 / 34 ms idle / loaded against 185 ms exact (Opus) and 14 ms against 158 ms (Sol), all with identical ids, so treat these as one run's numbers rather than exact figures. That disproves the audit's projection that 10M would need more than a second. The remaining worst case is a term that is common in old events but absent from the newest 2,000, which the "tail forced" rows simulate. It is bounded by the time box at 1M (155 ms max). At 10M it reached 206 ms on the broad term, because cancelling a multi-million-row GIN bitmap overruns the 120 ms box by about 75 ms. *Estimate:* an 80 ms box would hold that case under 200 ms. If the phase 9 load test shows more than 1% of searches truncated, or a p95 over 200 ms, that is the §4 ClickHouse trigger.

**Earlier shapes, rejected on measurement.**

- One-statement two-phase, with the head and tail in a single query and the tail gated on `count(head) < 26`. At 1M it measured 65 ms worst p95 (`data-model-1m-search-throughput.json`). At 10M the gate didn't stop the planner from running the tail (common 357 ms p95). Its tail plan also timed out on old low-df and no-match terms and returned 0 of 6 hits where the exact search takes 57 ms (`data-model-10m-search-two-phase.json`, which also holds the 10M baseline). The cause was the visibility `EXISTS` being flattened into a semi-join, which ANDed a 1.1M-row source index scan with the GIN bitmap (2,954 ms cold). The two-step tail applies visibility after materialising the GIN hits, which takes 1 ms.
- 30-day window: only trims the common case by 15% at 1M (152 ms p95 loaded).
- Expanding 1/7/30-day windows: fast at p50 but unstable at p95 (142–171 ms loaded at 1M).
- GIN `fastupdate=off`: didn't move search p95 and raised append p95 from 38 to 56 ms.
- tsvector or trigram indexes: they need plaintext, which breaks sealing.
- Per-term frequency stats: they amplify writes and leak term frequency.
- Per-org partitions: they don't help the hot org, which is 45% of events on its own.

The blind index stays, because sealing requires it.

## 11. Live tail and snapshots

**Tail (audit finding 5).** For each subscriber:

1. `LISTEN ledger_tail` and wait for the acknowledgement.
2. Catch up: `seq > cursor AND seq <= watermark`, in seq order.
3. On any notification for the org, run catch-up again. The payload is only a wake.
4. Every 30 seconds, and on reconnect, run catch-up regardless (the durable drain).

Writers send `pg_notify` inside the seq transaction. `bench/data-model-tail.ts` runs the two-session interleaving. With replay-then-LISTEN, the commit landing in the gap was missed until the drain. With LISTEN-then-replay it was seen. Under 4 concurrent writers × 2,000 commits it lost 4 without a per-org commit-order lock and 0 with one, which is why every seq writer takes the watermark lock (§3). The bench uses its own `bigserial` table and an advisory lock, so it proves the ordering principle, not the production store.

**Snapshots (audit finding 2).** A cursor carries `asOfSeq`. Events filter `seq <= S`. Membership uses `seq <= S AND (until_seq IS NULL OR until_seq > S)`, edges use the same pattern, and identities fold the log at S. The bench remaps a work item and an identity between pages: the pinned page 2 is unchanged and the live page 2 changes. It also rejects the bridges out of a chain root: the chain pinned at the old seq is unchanged and the live chain shrinks. This is one combined spike probe over `ledger_dm`; the native store's cursor reads don't do this yet.

**One state for native reads and triggers.** The scenario lab found native chains passing 3 of 16 checks against 14 of 16 for its own projection, because #1217's reads use `ledger.refs` and can't see linker or human links. In this model there is no second projection. `edges` replaces `refs`. Chain, `work.get`, timeline, search's `detailed` refs and the trigger matcher all read `edges` and `work_members`. Every cursor and every fire records the seq it evaluated at.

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
| 244 | trigger_state, fires | "Tell the customer when their P0 ticket ships" holds on wrk_B (a touches deploy succeeded and a part_of P0 ticket): fire (trg, wrk_B, cause k(deploy→PR #11), fire, cause_seq 244). wrk_C has no ticket, so it stays false |
| 250–251 | events | ENG-7 Done; `avazal.work.closed` wrk_B |
| 260 | events, … | A redeploy ships PR #10 again: `holds` is already true, so there is no second fire |
| 270 | link_log, edges, work_members | A human rejects PR #10 → ENG-7. PR #10's range closes; `avazal.work.split` and `avazal.work.opened` wrk_D (anchor PR #10); (PR #10, wrk_D, part_of); (deploy, wrk_D, touches) |

## 13. Measured against the plan's §4 targets (1M, PostgreSQL 18.3, 128 MB shared buffers)

| Read or write | Target | #1217 spike | This model (p50 / p95 ms) |
|---|---|---|---|
| Person timeline, today | < 20 ms | 6.6 (subjects) | Work-grouped page 1 9.4 / 9.9; page 2 9.2 / 9.7 |
| Chain / work item | < 50 ms | 4.8 | Chain over `edges` 5.1 / 5.9; `work.get` 2.8 / 4.1 |
| Search, 2 readers + writers, worst of 5 term classes | < 200 ms | 222 (203 in audit rerun) | Two-step, one run: worst p95 31 (1M) and 35 (10M, idle rare); tail forced: max 155 (1M) and 206 (10M) (§10) |
| Append 100 events | – | – | With edges 20.7 / 40.4 (refs 29.8 / 68.2) |
| Append 100 with 2 writers / + linker | – | – | 44.2 / 55.8 → 52.0 / 64.7 |
| Saturated hot-org ingest, 2 / 4 writers, + batched linker | – | – | Ingest 3,620 → 2,825 / 3,606 → 3,254 events/s, with the linker 14,200 / 24,800 events behind after 10 s (§3) |
| Link log append 100 | – | – | 7.8 / 11.1 |
| Late trusted link → trigger | – | – | 10.3 / 13.8, fires once, replay 0 (post-audit rerun 8.4 / 13.6) |
| Retracted cause → compensation | – | – | 14.5 / 18.0, one compensation per fire, replay 0 |
| Work merge | – | – | 2.1 / 3.5 |
| Identity read: hard map / projection / log as-of | – | – | 7.0 / 7.7 / 7.6 (p95) |
| Rebuild all projections | – | – | ~11 s |
| Link precision (nodes, trusted bridges) | – | 99.08% | 98.98%, recall 100%; triggers 100% / 100% |

**Bench runs, not tests.** This PR adds no tests; its only test change is one line in the SQL boundary allowlist. The tail interleaving, link re-assertion, trigger fire/compensate, snapshot remap and work-id stability results each come from a single bench run. The tests that should cover them are listed in the §12 row of §14 and are still to be written.

**Not measured.**

- 10M beyond search: chain, timeline, work and trigger reads were measured at 1M only. They are bounded by work-item or person size, not table size, so 10M should not change them, but that is an *estimate*.
- Real Jev latency and quality: the linking thread and the scenario lab own those calls. No Jev key was needed for storage, so none was fetched.
- Retention vacuum on the logs, many-org concurrency beyond one hot org, and extraction or identity quality on real payloads.
- Open for implementation, not tested in the native store: one shared sequence on `ledger.events`, ref tier/basis on search results (the bench checks ids only), matcher order under a durable cursor, `avazal.trigger.compensated` appends, and identity remap paging.
- Fully linked throughput at saturation: the M9 numbers are ingest rates while the linker fell behind.
- An 80 ms search time box: the 120 ms box was measured and overran to 206 ms at 10M in the forced worst case.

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
| §4 | Table: timeline row reads "grouped by work item"; chain row becomes "work item: membership plus `edges`"; search row becomes "two-step: newest 2,000, then on a miss an exact GIN tail older than the boundary, time-boxed; 35 ms p95 at 10M". Retention: logs follow event retention. Forgetting: evidence quotes sealed by source key; identity rows deleted |
| §5 | Remove parsing text into refs at intake. Add the AI linking setting beside the Slack writer, admin-only and off until the typesafe.ai disclosure |
| §6 | Rewrite around `identity_log`/`identities` (§7 here), `link_log`/`edges` (§4) and the linker (deterministic, then Jev). The tier table replaces the basis table |
| §7 | `timeline` returns work-item groups; `chain` becomes `work` (`work.get`); add `people.list/suggestions/decide/unlink/merge` and `links.decide`; `detailed` refs carry tier and confidence in every read; `asOfSeq` covers identities, links and membership; the live tail becomes LISTEN → catch-up → wake → 30 s drain |
| §8 | `trigger_state (trigger, work_id)`; evaluation in seq order from a cursor row; fires unique `(trigger, work_id, cause, op)` with a `compensate` row and an `avazal.trigger.compensated` event when the cause is retracted; inferred links never followed; `avazal.work.*` matchable; merge ORs state |
| §10 | New services: `LinkStore` (port, SQL only in its Postgres layer, covered by the SQL boundary test), `Linker` job runner, `LinkJudge` (thin HTTP client), the `links` budget pool |
| §12 | Phase 3: `edges`, `link_log`, `work_*`, one seq. Phase 4: deterministic linker and work deriver. New PR after phase 5: Jev linker behind the setting. Phase 6: triggers over work items. Tests to write (none exist yet; today these are single bench runs): tail interleaving (`data-model-tail.ts` as a Postgres test), snapshot remap for membership, identity and edges, concurrent budget reserve, the link re-assertion sequence, the fire/compensate sequence, and work-id agreement between incremental and rebuilt derivation |
| §13 | Launch gates: the tail test loses 0; the snapshot test passes; two-step search p95 < 200 ms with under 1% truncated in the load test |
| §15 / §16 | Record the decisions in §2 here; add the open decisions below |

## 15. Open decisions for Charlie

1. **Confidence (decision 1).** A: tiers decide and confidence is shown. B: per-org auto-accept bar. C: weighted. *Default: A, with B built and off.*
2. **AI linking setting.** Off until typesafe.ai is disclosed as a subprocessor, then admin opt-in; or on by default once disclosed. *Default: off, admin opt-in.*
3. **Identity auto-apply.** Verified only, or also high-confidence Jev. *Default: verified only.*
4. **Work close rule.** Ticket done, else all PRs merged or closed; `settled` follows pending judgements. *Default: as stated.*
5. **Search worst case.** A time box with "search older", or always exact (183 ms p95 at 1M and 29 s at 10M on a common term, §10). *Default: time box, set to 80 ms (the measured 120 ms box overran to 206 ms at 10M).*
6. **Linking budget.** $0.50 per org per day: about 200× the expected spend of a 10-person org, and 9× the every-event-eligible worst case at 5k events a day. *Default: $0.50.*
7. **MCP tool rename.** `chain` becomes `work`. *Default: rename before launch, since nothing depends on it yet.*

## Reproduce

```sh
cd packages/ledger
LEDGER_SEARCH_KEY=ledger-synthetic-fixtures-only LEDGER_EVENTS=1000000 bun bench/seed.ts
LEDGER_SEARCH_KEY=ledger-synthetic-fixtures-only LEDGER_EVENTS=1000000 LEDGER_DM_BUILD=true bun run bench:data-model
bun run bench:data-model-tail
```

`LEDGER_DM_SECTIONS` picks from `links,reads,trigger,search,stability,throughput` (default `links,reads,trigger,search`). `LEDGER_SEARCH_OPTIONS` limits the search options and `LEDGER_SEARCH_MEDIUM` skips the document-frequency scan. `bun run seed:stream` streams batches for 10M seeds; the 10M search run used:

```sh
LEDGER_DATABASE_URL=<10M database> LEDGER_SEARCH_KEY=ledger-synthetic-fixtures-only LEDGER_EVENTS=10000000 \
  LEDGER_DM_SECTIONS=search LEDGER_SEARCH_ROUNDS=5 LEDGER_SEARCH_MEDIUM=deploy \
  LEDGER_SEARCH_OPTIONS=two-step,two-step-forced-tail bun run bench:data-model
```

Raw results: `bench/results/data-model-1m.json` (links, reads, work, identity, trigger, first search pass), `data-model-1m-audit.json` (post-audit links, trigger, stability and two-step search), `data-model-1m-search-throughput.json` (baseline and rejected search shapes, lock throughput), `data-model-10m-search.json` (two-step), `data-model-10m-search-two-phase.json` (10M baseline and the rejected one-statement shape) and `data-model-tail.json`.
