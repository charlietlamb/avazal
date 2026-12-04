import type { PgClient } from "@effect/sql-pg";
import { Effect, Fiber, Ref } from "effect";
import { searchStatement } from "../src/postgres/search";
import { blindTerms } from "../src/postgres/tokens";
import { ingestRows, rolledBackAppend } from "./data-model-links";
import type { makeFixtures } from "./fixtures";
import { explainStatement, summarize, timed } from "./measure";

type Fixture = ReturnType<typeof makeFixtures>;

const DAY = 86_400_000;
const scanCap = 2000;
const candidates = [
  "scheduler",
  "billing",
  "notifications",
  "analytics",
  "auth",
  "search",
  "retry",
  "lease",
  "rollup",
  "invoice",
  "deploy",
  "flaky",
  "staging",
  "canary",
  "regression",
];

const visible = `EXISTS (SELECT 1 FROM ledger.sources s
  WHERE s.org_id = e.org_id AND s.id = e.source_id AND s.enabled)`;
const pick = `SELECT e.id, e.occurred_at, e.body -> 'title' AS title FROM ledger.events e`;
const match = `e.org_id = $1 AND e.search_terms @> $2::text[] AND ${visible}`;

const twoPhase = (forceTail: boolean) => `
  WITH recent AS MATERIALIZED (
    SELECT e.id, e.occurred_at, e.search_terms, e.org_id, e.source_id FROM ledger.events e
    WHERE e.org_id = $1 ORDER BY e.occurred_at DESC, e.id DESC LIMIT ${scanCap}
  ), head AS MATERIALIZED (
    SELECT e.id, e.occurred_at FROM recent e WHERE e.search_terms @> $2::text[] AND ${visible}
    ORDER BY e.occurred_at DESC, e.id DESC LIMIT 26
  ), tail AS (
    SELECT e.id, e.occurred_at FROM ledger.events e
    WHERE ${match} ${forceTail ? "" : "AND (SELECT count(*) FROM head) < 26"}
      AND e.occurred_at < (SELECT min(occurred_at) FROM recent)
    ORDER BY e.occurred_at + interval '0' DESC, e.id DESC LIMIT 26
  )
  SELECT hit.id, hit.occurred_at, e.body -> 'title' AS title
  FROM (SELECT * FROM head UNION ALL SELECT * FROM tail) hit
  JOIN ledger.events e ON e.id = hit.id
  ORDER BY hit.occurred_at DESC, hit.id DESC LIMIT 26`;

const windows = [1, 7, 30];
const windowed = `
  SELECT * FROM (
    ${[0, ...windows]
      .map((days, i) => {
        const upper = days
          ? `AND e.occurred_at < $3::timestamptz - interval '${days} days'`
          : "";
        const lower =
          windows[i] === undefined
            ? ""
            : `AND e.occurred_at >= $3::timestamptz - interval '${windows[i]} days'`;
        return `(${pick} WHERE ${match} ${lower} ${upper} ORDER BY e.occurred_at DESC, e.id DESC LIMIT 26)`;
      })
      .join(" UNION ALL ")}
  ) hit LIMIT 26`;

export const searchWorkload = (
  sql: PgClient.PgClient,
  fixture: Fixture,
  secret: string,
  rounds: number
) =>
  Effect.gen(function* () {
    const org = fixture.hotOrgId;
    const terms = (q: string) => `{${blindTerms(secret, org, q).join(",")}}`;
    const frequencies = yield* Effect.forEach(candidates, (word) =>
      sql
        .unsafe<{ df: number }>(
          "SELECT count(*)::int AS df FROM ledger.events e WHERE e.org_id = $1 AND e.search_terms @> $2::text[]",
          [org, terms(word)]
        )
        .pipe(Effect.map(([row]) => ({ word, df: row.df })))
    );
    const [{ total }] = yield* sql<{
      total: number;
    }>`SELECT count(*)::int AS total FROM ledger.events WHERE org_id = ${org}`;
    const target = (26 / scanCap) * total;
    const medium = [...frequencies].sort(
      (a, b) => Math.abs(a.df - target) - Math.abs(b.df - target)
    )[0];
    const queries = {
      common: fixture.searchQuery,
      broad: "preview",
      medium: medium.word,
      rare: "LDGA-41",
      "no-match": "unmatchedledgerterm",
    };
    const baseline = (q: string, from?: string) =>
      searchStatement(sql, org, secret, {
        query: q,
        ...(from ? { from } : {}),
      }).compile();
    const from30 = new Date(Date.parse(fixture.asOf) - 30 * DAY).toISOString();
    const options = {
      baseline: (q: string) => baseline(q),
      "window-30d": (q: string) => baseline(q, from30),
      "two-phase": (q: string) => [twoPhase(false), [org, terms(q)]] as const,
      "two-phase-forced-tail": (q: string) =>
        [twoPhase(true), [org, terms(q)]] as const,
      "expanding-windows": (q: string) =>
        [windowed, [org, terms(q), fixture.asOf]] as const,
    };
    const cases = Object.entries(options).flatMap(([option, build]) =>
      Object.entries(queries).map(([query, text]) => ({
        name: `${option}/${query}`,
        statement: build(text),
      }))
    );
    const reader = (offset: number) =>
      Effect.forEach(
        Array.from(
          { length: rounds * cases.length },
          (_, i) => cases[(i + offset) % cases.length]
        ),
        ({ name, statement: [text, params] }) =>
          timed(sql.unsafe(text, params)).pipe(
            Effect.map(({ ms, value }) => ({ name, ms, hits: value.length }))
          )
      );
    const readers = Effect.forEach([0, 3], reader, { concurrency: 2 }).pipe(
      Effect.map((rows) => rows.flat())
    );
    const rows = yield* ingestRows(fixture, secret);
    const appends = yield* Ref.make<readonly number[]>([]);
    const stopped = yield* Ref.make(false);
    const writer = (offset: number) =>
      Effect.gen(function* () {
        for (let run = offset; !(yield* Ref.get(stopped)); run += 2) {
          const { ms } = yield* timed(rolledBackAppend(sql, org, rows(run)));
          yield* Ref.update(appends, (values) => [...values, ms]);
          yield* Effect.sleep("100 millis");
        }
      });
    yield* readers;
    const idle = yield* readers;
    const writers = yield* Effect.forEach([0, 1], (offset) =>
      Effect.fork(writer(offset))
    );
    yield* readers;
    const loaded = yield* readers;
    yield* Ref.set(stopped, true);
    yield* Fiber.joinAll(writers);
    const plans = yield* Effect.forEach(
      cases.filter(({ name }) => !name.endsWith("/broad")),
      ({ name, statement: [text, params] }) =>
        explainStatement(sql, { compile: () => [text, params] }).pipe(
          Effect.map((plan) => ({ name, plan }))
        )
    );
    const report = (samples: typeof idle) =>
      cases.map(({ name }) => {
        const matched = samples.filter((row) => row.name === name);
        const ms = matched.map((row) => row.ms);
        return {
          ...summarize(name, ms),
          max: Math.max(...ms),
          hits: Math.max(...matched.map((row) => row.hits)),
        };
      });
    const worst = (summaries: ReturnType<typeof report>) =>
      Object.keys(options).map((option) => {
        const own = summaries.filter(({ name }) =>
          name.startsWith(`${option}/`)
        );
        return {
          option,
          worstP95: Math.max(...own.map((row) => row.p95)),
          worstMax: Math.max(...own.map((row) => row.max)),
        };
      });
    const idleReport = report(idle);
    const loadedReport = report(loaded);
    return {
      orgEvents: total,
      scanCap,
      frequencies,
      medium,
      readers: 2,
      idle: idleReport,
      loaded: loadedReport,
      worst: { idle: worst(idleReport), loaded: worst(loadedReport) },
      appends: summarize("append-100-rolled-back", yield* Ref.get(appends)),
      plans,
    };
  });
