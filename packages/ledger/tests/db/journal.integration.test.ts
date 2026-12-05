import { expect } from "bun:test";
import {
  copyFile,
  mkdir,
  mkdtemp,
  readFile,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ledgerScope } from "@avazal/crypto/scopes/scope";
import { it } from "@avazal/testing/effect-test";
import { type SQL, sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Effect } from "effect";
import { LedgerDatabase } from "../../src/db/ledger-database";
import { migrateLedger } from "../../src/db/ledger-migrated";
import { migrationsFolder, migrationsTable } from "../../src/db/migrations";
import { TestLedger } from "../support/test-ledger";

const TABLES = [
  "batches",
  "current_versions",
  "data_keys",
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
  "slack_backfills",
  "slack_channels",
  "slack_home_users",
  "slack_installs",
  "slack_oauth_states",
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

const refusal = (
  query: SQL | ((db: typeof LedgerDatabase.Service) => Promise<unknown>)
) =>
  Effect.flatMap(LedgerDatabase, (db) =>
    Effect.tryPromise(() =>
      typeof query === "function" ? query(db) : db.execute(query)
    )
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

const shredChannel = (legacy = false) =>
  sql`with target as (select generation from ledger.source_targets where org_id = 'org_1' and source_id = 'src_1' and target = 'C9'), erased as (insert into ledger.erasures (org_id, scope, key, generation, source_id, erased_at) select 'org_1', 'channel', 'C9', generation, 'src_1', now() from target returning generation) insert into ledger.wipe_jobs (org_id, scope, key, generation, created_at${legacy ? sql`` : sql`, source_id`}) select 'org_1', 'channel', 'C9', generation, now()${legacy ? sql`` : sql`, 'src_1'`} from erased`;

const EVENT = `evt_${"a".repeat(26)}`;
const FABRICATED = `evt_${"b".repeat(26)}`;

const seedEvent = (org: string) =>
  execute(
    sql`with source as (insert into ledger.sources (org_id, id, kind, name, created_by, granted_at, created_at) values (${org}, 'src_evidence', 'generic', 'Evidence', 'test', now(), now()) on conflict do nothing) insert into ledger.events (org_id, id, logical_id, version_hash, source_id, key_scope, type, subject, occurred_at, received_at, time_source, body) values (${org}, ${EVENT}, 'src_evidence:1', '\\x01', 'src_evidence', ${ledgerScope(org, "src_evidence")}, 'note.added', 'note:1', now(), now(), 'received', '\\x00') on conflict do nothing`
  );

const linkWithEvidence = (evidence: unknown[], org = "org_1") =>
  sql`insert into ledger.link_log (org_id, key, op, from_ref, to_ref, rel, tier, confidence, method, linker_version, evidence, evidence_hash) values (${org}, '\\x00', 'assert', 'a:1', 'b:2', 'fixes', 'extracted', 1, 'm', 'v', ${JSON.stringify(evidence)}::jsonb, '\\x00')`;

const journal: { entries: { idx: number; tag: string }[] } = JSON.parse(
  await readFile(join(migrationsFolder, "meta/_journal.json"), "utf8")
);
const JOURNAL_SIZE = journal.entries.length;
const upToVerification = journal.entries.filter((entry) => entry.idx <= 3);

const through = (entries: typeof journal.entries) =>
  Effect.promise(async () => {
    const folder = await mkdtemp(join(tmpdir(), "ledger-journal-"));
    await mkdir(join(folder, "meta"));
    await writeFile(
      join(folder, "meta/_journal.json"),
      JSON.stringify({ ...journal, entries })
    );
    for (const { tag } of entries) {
      await copyFile(
        join(migrationsFolder, `${tag}.sql`),
        join(folder, `${tag}.sql`)
      );
    }
    return folder;
  });

const migrateFrom = (folder: string) =>
  Effect.flatMap(LedgerDatabase, (db) =>
    Effect.promise(() =>
      migrate(db, { migrationsFolder: folder, ...migrationsTable })
    )
  );

const evidenceTriggers = rows<{ name: string }>(
  sql`select tgname as name from pg_trigger where tgrelid = 'ledger.link_log'::regclass and not tgisinternal`
).pipe(Effect.map((found) => found.map(({ name }) => name)));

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
      expect(before).toBe(JOURNAL_SIZE);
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
          sql`insert into ledger.wipe_jobs (org_id, source_id, scope, key, generation, created_at) values ('org_1', 'src_1', 'message', 'C1:1.0', 1, now())`
        )
      ).toBe("23503");
    })
  );

  test.effect("a channel chosen again can be shredded again", () =>
    Effect.gen(function* () {
      yield* execute(
        sql`insert into ledger.sources (org_id, id, kind, name, created_by, granted_at, created_at) values ('org_1', 'src_1', 'slack', 'Slack', 'test', now(), now())`
      );
      yield* execute(
        sql`insert into ledger.source_targets (org_id, source_id, target, state, chosen_by, chosen_at) values ('org_1', 'src_1', 'C9', 'recording', 'per_a', now())`
      );
      yield* execute(shredChannel());
      yield* execute(
        sql`update ledger.source_targets set generation = generation + 1, state = 'recording' where org_id = 'org_1' and target = 'C9'`
      );
      yield* execute(shredChannel());
      expect(yield* refusal(shredChannel())).toBe("23505");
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

  test.effect(
    "link evidence names only events stored in its organization",
    () =>
      Effect.gen(function* () {
        yield* seedEvent("org_1");
        yield* seedEvent("org_2");
        yield* execute(linkWithEvidence([{ eventId: EVENT }]));
        expect(
          yield* refusal(linkWithEvidence([{ eventId: FABRICATED }]))
        ).toBe("23503");
        expect(
          yield* refusal(
            linkWithEvidence([{ eventId: EVENT }, { eventId: FABRICATED }])
          )
        ).toBe("23503");
        expect(
          yield* refusal(linkWithEvidence([{ eventId: EVENT }], "org_3"))
        ).toBe("23503");
        expect(
          yield* refusal(
            sql`update ledger.link_log set org_id = 'org_3' where org_id = 'org_1'`
          )
        ).toBe("23503");
        expect(
          yield* refusal(
            sql`delete from ledger.events where org_id = 'org_1' and id = ${EVENT}`
          )
        ).toBe("23503");
        expect(
          yield* refusal((db) =>
            db.transaction(
              (tx) =>
                tx.execute(
                  sql`delete from ledger.events where org_id = 'org_2' and id = ${EVENT}`
                ),
              { isolationLevel: "repeatable read" }
            )
          )
        ).toBe("40001");
        yield* execute(
          sql`delete from ledger.events where org_id = 'org_2' and id = ${EVENT}`
        );
      })
  );

  test.effect("link evidence holds references, never quote text", () =>
    Effect.gen(function* () {
      yield* seedEvent("org_1");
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
        sql`select conname as name from pg_constraint where connamespace = 'ledger'::regnamespace and (contype = 'x' or pg_get_constraintdef(oid) ~ 'until_seq >=? seq') order by conname`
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
      expect(yield* journalSize).toBe(JOURNAL_SIZE);
    })
  );

  test.effect("upgrades a ledger migrated through 0003_verification", () =>
    Effect.gen(function* () {
      yield* execute(sql`drop schema ledger cascade`);
      yield* execute(sql`drop table drizzle.__ledger_migrations`);
      yield* migrateFrom(yield* through(upToVerification));
      expect(yield* journalSize).toBe(upToVerification.length);
      expect(yield* evidenceTriggers).toEqual([]);
      yield* execute(linkWithEvidence([{ eventId: FABRICATED }]));
      yield* migrateLedger;
      expect(yield* journalSize).toBe(JOURNAL_SIZE);
      expect(yield* evidenceTriggers).toEqual(["link_log_evidence_event_fk"]);
      expect(yield* refusal(linkWithEvidence([{ eventId: FABRICATED }]))).toBe(
        "23503"
      );
      const kept = yield* rows<{ count: number }>(
        sql`select count(*)::int as count from ledger.link_log`
      );
      expect(kept).toEqual([{ count: 1 }]);
    })
  );

  test.effect(
    "backfills wipe job sources and requeues residual message wipes",
    () =>
      Effect.gen(function* () {
        yield* execute(sql`drop schema ledger cascade`);
        yield* execute(sql`drop table drizzle.__ledger_migrations`);
        yield* migrateFrom(
          yield* through(journal.entries.filter(({ idx }) => idx <= 11))
        );
        yield* execute(sql`insert into ledger.sources (org_id, id, kind, name, created_by, granted_at, created_at)
        values ('org_1', 'src_1', 'slack', 'Slack', 'test', now(), now()),
          ('org_1', 'src_2', 'slack', 'Slack', 'test', now(), now())`);
        yield* execute(sql`insert into ledger.source_targets (org_id, source_id, target, state, chosen_by, chosen_at)
        values ('org_1', 'src_1', 'C9', 'recording', 'per_a', now())`);
        yield* execute(shredChannel(true));
        yield* execute(sql`with erased as (
        insert into ledger.erasures (org_id, source_id, scope, key, generation, erased_at)
        values ('org_1', 'src_1', 'message', 'C9:1.0', 1, now()),
          ('org_1', 'src_1', 'message', 'C9:2.0', 1, now())
        returning org_id, scope, key, generation
      ) insert into ledger.wipe_jobs (org_id, scope, key, generation, created_at, done_at, state)
        select org_id, scope, key, generation, now(), now(), 'done' from erased`);
        yield* execute(sql`insert into ledger.deliveries (org_id, id, source_id, key_scope, payload, message_keys, received_at)
        values ('org_1', 'fixture_1', 'src_1', 'ledger:org_1:src_1:C9', decode('00', 'hex'), array['C9:1.0'], now()),
          ('org_1', 'fixture_2', 'src_2', 'ledger:org_1:src_2:C9', decode('00', 'hex'), array['C9:2.0'], now())`);
        yield* migrateLedger;
        expect(
          yield* rows<{ key: string; state: string; done: boolean }>(
            sql`select key, state, done_at is not null as done from ledger.wipe_jobs where org_id = 'org_1' and scope = 'message' order by key`
          )
        ).toEqual([
          { key: "C9:1.0", state: "pending", done: false },
          { key: "C9:2.0", state: "done", done: true },
        ]);
        yield* execute(sql`with erased as (
        insert into ledger.erasures (org_id, scope, key, generation, source_id, erased_at)
        values ('org_1', 'channel', 'C9', 1, 'src_2', now()) returning org_id, source_id, scope, key, generation
      ) insert into ledger.wipe_jobs (org_id, source_id, scope, key, generation, created_at)
        select org_id, source_id, scope, key, generation, now() from erased`);
        expect(
          yield* rows<{ source_id: string }>(
            sql`select source_id from ledger.wipe_jobs where org_id = 'org_1' and key = 'C9' order by source_id`
          )
        ).toEqual([{ source_id: "src_1" }, { source_id: "src_2" }]);
      })
  );
});
