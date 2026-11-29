import { ChatLookupsLive } from "@avazal/chat/repositories/chat-lookups";
import { ChatDirectoryLive } from "@avazal/chat/repositories/members/chat-directory";
import { RateBudgetsUnlimited } from "@avazal/chat/repositories/rate-budgets";
import { Database } from "@avazal/db/client";
import { type Envelope, SlackFake } from "@avazal/fakes/slack/slack-fake";
import { DEFAULT_WORKSPACE } from "@avazal/fakes/slack/workspace/default-workspace";
import { SLACK_PROVIDER_ID } from "@avazal/slack/transport/wire";
import { adminQuery } from "@avazal/testing/test-database";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Clock, Console, Effect, Layer } from "effect";
import { ChatIngest } from "../../src/services/ingest/ingest";
import { connect, harness, takeArrivals, takeJobs, signed } from "../harness";
import { addChannel, drainTimed, percentile } from "./load-scenarios";

const { alice, bob } = DEFAULT_WORKSPACE;
const CHANNEL = "C0AUDIT";
const N = Number(process.env.AUDIT_N ?? 30);
const DIRECT = "postgres://postgres@127.0.0.1:55432/postgres";
const PROXY_STATS = "http://127.0.0.1:55434";

const proxy = (path: string) =>
  Effect.promise(() =>
    fetch(`${PROXY_STATS}${path}`).then(
      (r) => r.json() as Promise<{ up: number; down: number }>
    )
  );

const measure = (
  kind: string,
  dbName: string,
  envelopes: readonly (Envelope | object)[]
) =>
  Effect.gen(function* () {
    const ingest = yield* ChatIngest;
    yield* takeJobs;
    yield* takeArrivals;
    yield* adminQuery(DIRECT, "select pg_stat_statements_reset()");
    yield* proxy("/reset");
    const latencies: number[] = [];
    for (const envelope of envelopes) {
      const at = yield* Clock.currentTimeMillis;
      yield* ingest.receive(SLACK_PROVIDER_ID, signed(envelope, at), {
        trusted: false,
      });
      latencies.push((yield* Clock.currentTimeMillis) - at);
    }
    const bytes = yield* proxy("/");
    const jobs = yield* takeJobs;
    const arrivals = yield* takeArrivals;
    const rows = (yield* adminQuery(
      DIRECT,
      `select calls::int, rows::int, round(total_exec_time::numeric,2)::float as ms, wal_bytes::bigint::int as wal, left(regexp_replace(query, '\\s+', ' ', 'g'), 160) as q
       from pg_stat_statements where dbid = (select oid from pg_database where datname = '${dbName}')
       and query not ilike '%pg_stat_statements%' order by calls desc, ms desc`
    )) as { calls: number; rows: number; ms: number; wal: number; q: string }[];
    const n = envelopes.length;
    const calls = rows.reduce((s, r) => s + r.calls, 0);
    const written = rows
      .filter((r) => /^(insert|update|delete)/i.test(r.q.trim()))
      .reduce((s, r) => s + r.rows, 0);
    yield* Console.log(
      JSON.stringify({
        kind,
        events: n,
        statementsPerEvent: +(calls / n).toFixed(2),
        txnsPerEvent: +(
          (rows.find((r) => /^begin/i.test(r.q))?.calls ?? 0) / n
        ).toFixed(2),
        rowsWrittenPerEvent: +(written / n).toFixed(2),
        walBytesPerEvent: Math.round(rows.reduce((s, r) => s + r.wal, 0) / n),
        bytesToDbPerEvent: Math.round(bytes.up / n),
        bytesFromDbPerEvent: Math.round(bytes.down / n),
        dbExecMsPerEvent: +(rows.reduce((s, r) => s + r.ms, 0) / n).toFixed(2),
        latencyP50Ms: percentile(latencies, 0.5),
        latencyP95Ms: percentile(latencies, 0.95),
        jobsEnqueued: jobs.map((j) => j._tag),
        arrivals: arrivals.length,
      })
    );
    for (const r of rows) {
      yield* Console.log(
        `  ${kind} | ${(r.calls / n).toFixed(2)}/evt | rows ${r.rows} | ${r.q}`
      );
    }
  });

const audit = Effect.gen(function* () {
  const fake = yield* SlackFake;
  const db = yield* Database;
  yield* fake.setAutoEvents(false);
  yield* addChannel(CHANNEL, "audit");
  yield* connect("chataudit", alice);
  yield* drainTimed;
  const [{ name }] = (yield* Effect.promise(() =>
    db.execute(sql`select current_database() as name`)
  )).rows as { name: string }[];

  const post = (i: number, threadTs?: string) =>
    fake.post({
      channel: CHANNEL,
      user: i % 2 === 0 ? bob : alice,
      text: `audit message ${i} with some ordinary words in it`,
      ...(threadTs === undefined ? {} : { threadTs }),
    });

  const warm = yield* Effect.forEach(Array.from({ length: 5 }), (_, i) =>
    post(1000 + i)
  );
  yield* measure(
    "warmup",
    name,
    warm.map((p) => p.envelope)
  );
  yield* drainTimed;

  const tops = yield* Effect.forEach(Array.from({ length: N }), (_, i) =>
    post(i)
  );
  yield* measure(
    "new top-level message",
    name,
    tops.map((p) => p.envelope)
  );
  yield* drainTimed;

  const root = tops[0];
  const replies = yield* Effect.forEach(Array.from({ length: N }), (_, i) =>
    post(2000 + i, root?.ts)
  );
  yield* measure(
    "thread reply",
    name,
    replies.map((p) => p.envelope)
  );
  yield* drainTimed;

  const edits = yield* Effect.forEach(tops, (p, i) =>
    fake.edit({ channel: CHANNEL, ts: p.ts, text: `edited ${i}` })
  );
  yield* measure("edit", name, edits);
  yield* drainTimed;

  const reactions = yield* Effect.forEach(tops, (p) =>
    fake.react({ channel: CHANNEL, ts: p.ts, name: "eyes", user: alice })
  );
  yield* measure("reaction added", name, reactions);
  yield* drainTimed;

  yield* measure(
    "duplicate redelivery",
    name,
    tops.map((p) => p.envelope)
  );

  const removals = yield* Effect.forEach(tops, (p) =>
    fake.remove(CHANNEL, p.ts)
  );
  yield* measure("delete", name, removals);
  yield* drainTimed;
});

const layer = Layer.mergeAll(ChatDirectoryLive, ChatLookupsLive).pipe(
  Layer.provideMerge(harness(true, {}, RateBudgetsUnlimited))
);

it.live(layer, 600_000)("per-event ingest cost audit", (it) => {
  it.effect("measures queries and bytes per Slack event", () => audit);
});
