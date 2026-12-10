import { Cipher } from "@avazal/crypto/sealing/cipher";
import { drizzle } from "drizzle-orm/node-postgres";
import { Effect, Either, Layer } from "effect";
import { Client } from "pg";
import type { CueEvent } from "../../src/asks/cues/addressees";
import { channelAsks } from "../../src/asks/store/channel-asks";

const PLAN_LINE = /Execution Time|Planning Time|^\s*->.*(Scan|Join)/;
const empty = new TextEncoder().encode(JSON.stringify({ title: "sealed" }));
const Sealed = Layer.succeed(
  Cipher,
  Cipher.of({
    open: () => Effect.succeed(empty),
    openAll: (values) => Effect.succeed(values.map(() => Either.right(empty))),
    seal: () => Effect.dieMessage("read only"),
  })
);

const [org, days = "14", size = "500"] = process.argv.slice(2);
const client = new Client({
  connectionString: process.env.LEDGER_DATABASE_URL,
});
await client.connect();
await client.query("begin read only");
await client.query("set local statement_timeout = '120s'");
const queries: { sql: string; params: unknown[] }[] = [];
const db = drizzle(client, {
  logger: { logQuery: (query, params) => queries.push({ sql: query, params }) },
});

const { rows } = await client.query<{
  id: string;
  actor: string;
  occurred_at: Date;
}>(
  `select e.id, e.actor, e.occurred_at from ledger.events e
    join ledger.sources s on s.org_id = e.org_id and s.id = e.source_id
    where e.org_id = $1 and s.kind = 'slack' and e.type = 'slack.message.posted'
      and e.actor is not null and e.occurred_at > now() - make_interval(days => $2)
    order by e.seq`,
  [org, Number(days)]
);

const stub = (row: (typeof rows)[number]): CueEvent => ({
  id: row.id,
  type: "slack.message.posted",
  subject: row.id,
  sourceKind: "slack",
  actor: row.actor,
  occurredAt: row.occurred_at,
  data: { channel: "C", mentions: [] },
  title: "",
  text: "x",
});

const counts: number[] = [];
const timings: number[] = [];
for (let at = 0; at < rows.length; at += Number(size)) {
  const batch = rows.slice(at, at + Number(size)).map(stub);
  const start = performance.now();
  const found = await Effect.runPromise(
    channelAsks(db, org ?? "", batch).pipe(Effect.provide(Sealed))
  );
  timings.push(performance.now() - start);
  for (const event of batch) {
    counts.push(found.get(event.id)?.length ?? 0);
  }
}

const candidateQuery = queries.find(({ sql }) => sql.includes("as role"));
const explain = candidateQuery
  ? await client.query(
      `explain (analyze, buffers) ${candidateQuery.sql}`,
      candidateQuery.params
    )
  : { rows: [] };
await client.query("rollback");
await client.end();

const histogram: Record<number, number> = {};
for (const count of counts) {
  histogram[count] = (histogram[count] ?? 0) + 1;
}
console.log(
  JSON.stringify({
    posts: rows.length,
    withCandidates: counts.filter((count) => count > 0).length,
    histogram,
    batchMs: timings.map(Math.round),
    plan: explain.rows
      .map((row) => row["QUERY PLAN"])
      .filter((line: string) => PLAN_LINE.test(line))
      .slice(0, 40),
  })
);
