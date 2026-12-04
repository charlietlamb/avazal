import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { type SQL, sql } from "drizzle-orm";
import { Effect } from "effect";
import { LedgerDatabase } from "../../src/db/ledger-database";
import { migrateLedger } from "../../src/db/ledger-migrated";
import { TestLedger } from "../support/test-ledger";

const TABLES = [
  "batches",
  "current_versions",
  "dedupe",
  "deliveries",
  "delivery_events",
  "edges",
  "erasures",
  "events",
  "identities",
  "identity_log",
  "keys",
  "link_jobs",
  "link_log",
  "match_queue",
  "oauth_access_token",
  "oauth_client",
  "oauth_consent",
  "oauth_refresh_token",
  "source_targets",
  "sources",
  "usage",
  "verification",
  "version_backing",
  "version_log",
  "watermarks",
  "wipe_jobs",
  "work_items",
  "work_members",
];

const SEQ_LOGS = ["events", "identity_log", "link_log", "version_log"];

const execute = (query: SQL) =>
  Effect.flatMap(LedgerDatabase, (db) =>
    Effect.promise(() => db.execute(query))
  );

const rows = <A>(query: SQL) =>
  Effect.map(execute(query), (result) => result.rows as A[]);

const refusal = (query: SQL) =>
  Effect.flatMap(LedgerDatabase, (db) =>
    Effect.tryPromise(() => db.execute(query))
  ).pipe(
    Effect.flip,
    Effect.map(
      (error) => (error.cause as { cause?: { code?: string } }).cause?.code
    )
  );

const tablesIn = (schema: string) =>
  rows<{ name: string }>(
    sql`select table_name as name from information_schema.tables where table_schema = ${schema} order by table_name`
  ).pipe(Effect.map((found) => found.map(({ name }) => name)));

const journalSize = rows<{ count: number }>(
  sql`select count(*)::int as count from drizzle.__ledger_migrations`
).pipe(Effect.map(([row]) => row?.count));

const identity = (
  person: string,
  applied: boolean,
  seq: number,
  until: number | null
) =>
  sql`insert into ledger.identities (org_id, actor, person_id, tier, confidence, applied, seq, until_seq) values ('org_1', 'slack:U1', ${person}, 'confirmed', 1, ${applied}, ${seq}, ${until})`;

const shredChannel = sql`with target as (select generation from ledger.source_targets where org_id = 'org_1' and source_id = 'src_1' and target = 'C9'), erased as (insert into ledger.erasures (org_id, scope, key, generation, source_id, erased_at) select 'org_1', 'channel', 'C9', generation, 'src_1', now() from target returning generation) insert into ledger.wipe_jobs (org_id, scope, key, generation, created_at) select 'org_1', 'channel', 'C9', generation, now() from erased`;

const EVENT = `evt_${"a".repeat(26)}`;

const linkWithEvidence = (evidence: unknown[]) =>
  sql`insert into ledger.link_log (org_id, key, op, from_ref, to_ref, rel, tier, confidence, method, linker_version, evidence, evidence_hash) values ('org_1', '\\x00', 'assert', 'a:1', 'b:2', 'fixes', 'extracted', 1, 'm', 'v', ${JSON.stringify(evidence)}::jsonb, '\\x00')`;

it.layer(TestLedger)("ledger journal", (test) => {
  test.effect("creates every ledger table and leaves public to accounts", () =>
    Effect.gen(function* () {
      expect(yield* tablesIn("ledger")).toEqual(TABLES);
      expect(yield* tablesIn("public")).toEqual(["session", "user"]);
    })
  );

  test.effect("shares phase 0's journal and reapplies nothing", () =>
    Effect.gen(function* () {
      const before = yield* journalSize;
      yield* migrateLedger;
      expect(yield* journalSize).toBe(before);
      expect(before).toBe(4);
    })
  );

  test.effect("every log takes its seq from the one ledger sequence", () =>
    Effect.gen(function* () {
      const logs = yield* rows<{ table: string }>(
        sql`select table_name as table from information_schema.columns where table_schema = 'ledger' and column_name = 'seq' and column_default = 'nextval(''ledger.seq''::regclass)' order by table_name`
      );
      expect(logs.map(({ table }) => table)).toEqual(SEQ_LOGS);
    })
  );

  test.effect("indexes event types for prefix scans", () =>
    Effect.gen(function* () {
      const [index] = yield* rows<{ definition: string }>(
        sql`select indexdef as definition from pg_indexes where schemaname = 'ledger' and indexname = 'events_type_idx'`
      );
      expect(index?.definition).toContain("type text_pattern_ops");
    })
  );

  test.effect("refuses overlapping identity history", () =>
    Effect.gen(function* () {
      yield* execute(identity("per_a", true, 1, 3));
      yield* execute(identity("per_a", false, 3, null));
      yield* execute(identity("per_b", true, 3, null));
      expect(yield* refusal(identity("per_c", true, 2, 4))).toBe("23P01");
      expect(yield* refusal(identity("per_a", false, 2, 5))).toBe("23P01");
      expect(yield* refusal(identity("per_d", false, 4, 4))).toBe("23514");
    })
  );

  test.effect("a wipe job belongs to an erasure", () =>
    Effect.gen(function* () {
      expect(
        yield* refusal(
          sql`insert into ledger.wipe_jobs (org_id, scope, key, generation, created_at) values ('org_1', 'message', 'C1:1.0', 1, now())`
        )
      ).toBe("23503");
    })
  );

  test.effect("a channel chosen again can be shredded again", () =>
    Effect.gen(function* () {
      yield* execute(
        sql`insert into ledger.sources (org_id, id, kind, granted_at, created_at) values ('org_1', 'src_1', 'slack', now(), now())`
      );
      yield* execute(
        sql`insert into ledger.source_targets (org_id, source_id, target, state, chosen_by, chosen_at) values ('org_1', 'src_1', 'C9', 'recording', 'per_a', now())`
      );
      yield* execute(shredChannel);
      yield* execute(
        sql`update ledger.source_targets set generation = generation + 1, state = 'recording' where org_id = 'org_1' and target = 'C9'`
      );
      yield* execute(shredChannel);
      expect(yield* refusal(shredChannel)).toBe("23505");
      const jobs = yield* rows<{ generation: number }>(
        sql`select generation from ledger.wipe_jobs where org_id = 'org_1' and key = 'C9' order by generation`
      );
      expect(jobs.map(({ generation }) => generation)).toEqual([1, 2]);
    })
  );

  test.effect("link evidence holds at most 20 references", () =>
    Effect.gen(function* () {
      expect(
        yield* refusal(
          linkWithEvidence(
            Array.from({ length: 21 }, () => ({ eventId: EVENT }))
          )
        )
      ).toBe("23514");
    })
  );

  test.effect("link evidence holds references, never quote text", () =>
    Effect.gen(function* () {
      yield* execute(
        linkWithEvidence([
          { eventId: EVENT, field: "text", span: { start: 0, end: 5 } },
          { eventId: EVENT, field: "title" },
        ])
      );
      const span = { start: 0, end: 5 };
      for (const evidence of [
        [{ quote: "secret plaintext" }],
        [{ eventId: EVENT, quote: "secret plaintext" }],
        [{ eventId: 1 }],
        [EVENT],
        [[{ eventId: EVENT }]],
        [[{ eventId: EVENT, quote: "secret plaintext" }]],
        [{ eventId: "evt_1" }],
        [{ eventId: `${EVENT}${"x".repeat(5000)}` }],
        [{ eventId: [EVENT, "secret plaintext"] }],
        [{ eventId: EVENT, field: "secret plaintext" }],
        [{ eventId: EVENT, field: ["title", "secret plaintext"] }],
        [{ eventId: EVENT, span: { start: 0, end: 201 } }],
        [{ eventId: EVENT, span: { start: 5, end: 5 } }],
        [{ eventId: EVENT, span: { start: -1, end: 5 } }],
        [{ eventId: EVENT, span: { start: 0.5, end: 5 } }],
        [{ eventId: EVENT, span: { start: "0", end: 5 } }],
        [{ eventId: EVENT, span: { ...span, quote: "secret" } }],
        [
          {
            eventId: EVENT,
            span: [span, { start: "secret plaintext", end: "x" }],
          },
        ],
        [{ eventId: EVENT, span: [span, { start: 0, end: 5000 }] }],
        [{ eventId: EVENT, span: { start: [0], end: [5] } }],
      ]) {
        expect(yield* refusal(linkWithEvidence(evidence))).toBe("23514");
      }
    })
  );

  test.effect("keeps the hand-written range constraints", () =>
    Effect.gen(function* () {
      const found = yield* rows<{ name: string }>(
        sql`select conname as name from pg_constraint where connamespace = 'ledger'::regnamespace and (contype = 'x' or pg_get_constraintdef(oid) like '%until_seq > seq%') order by conname`
      );
      expect(found.map(({ name }) => name)).toEqual([
        "current_versions_range_check",
        "edges_range_check",
        "identities_applied_excl",
        "identities_range_check",
        "identities_range_excl",
        "work_members_range_check",
      ]);
    })
  );

  test.effect("a staging reset clears the schema and its journal rows", () =>
    Effect.gen(function* () {
      yield* execute(sql`drop schema ledger cascade`);
      yield* migrateLedger;
      expect(yield* tablesIn("ledger")).toEqual([]);
      yield* execute(sql`drop table drizzle.__ledger_migrations`);
      yield* migrateLedger;
      expect(yield* tablesIn("ledger")).toEqual(TABLES);
      expect(yield* journalSize).toBe(4);
    })
  );
});
