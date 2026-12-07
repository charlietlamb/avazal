import { DatabaseConfigLive } from "@avazal/db-client/database-config";
import { sql } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { LedgerDatabase, LedgerDatabaseLive } from "../src/db/ledger-database";

const orgId = "vIZYK3BRFXKURumlw3Q4BN3HkHag6ERS";

const program = Effect.gen(function* () {
  const db = yield* LedgerDatabase;
  const run = (query: ReturnType<typeof sql>) =>
    Effect.promise(() => db.execute(query)).pipe(
      Effect.map((result) => (result as { rows: unknown[] }).rows)
    );
  const readOnly = yield* run(
    sql`select current_setting('default_transaction_read_only') as read_only, current_setting('statement_timeout') as timeout`
  );
  const jobs = yield* run(
    sql`select linker_version, state, count(*)::int as n from ledger.link_jobs where org_id = ${orgId} and linker_version in ('1.3.2', '1.3.3', '1.3.4') group by 1, 2 order by 1, 2`
  );
  const events = yield* run(
    sql`select id, subject, occurred_at from ledger.events where org_id = ${orgId} and (id like 'evt_3qe50sh6%' or id like 'evt_3un04455%') order by occurred_at`
  );
  const edges = yield* run(
    sql`select g.from_ref, g.to_ref, g.rel, g.tier, g.origin, g.basis, g.seq, g.until_seq
      from ledger.edges g
      where g.org_id = ${orgId}
        and (g.from_ref in (select e.id from ledger.events e where e.org_id = ${orgId} and e.id like 'evt_3qe50sh6%')
          or g.from_ref in (select e.subject from ledger.events e where e.org_id = ${orgId} and e.id like 'evt_3qe50sh6%')
          or g.to_ref in (select e.id from ledger.events e where e.org_id = ${orgId} and e.id like 'evt_3qe50sh6%'))
      order by g.seq`
  );
  const job = yield* run(
    sql`select j.root, j.linker_version, j.state, j.done_seq from ledger.link_jobs j
      where j.org_id = ${orgId} and j.root in (
        select e.subject from ledger.events e where e.org_id = ${orgId} and (e.id like 'evt_3qe50sh6%' or e.id like 'evt_3un04455%'))
      order by j.linker_version`
  );
  console.log(JSON.stringify({ readOnly, jobs, events, edges, job }));
});

await Effect.runPromise(
  program.pipe(
    Effect.provide(LedgerDatabaseLive.pipe(Layer.provide(DatabaseConfigLive)))
  )
);
