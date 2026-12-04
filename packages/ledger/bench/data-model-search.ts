import type { SqlError } from "@effect/sql/SqlError";
import type { PgClient } from "@effect/sql-pg";
import { Effect, Fiber, Ref } from "effect";
import { searchStatement } from "../src/postgres/search";
import { blindTerms } from "../src/postgres/tokens";
import { ingestRows, rolledBackAppend } from "./data-model-links";
import type { makeFixtures } from "./fixtures";
import { explainStatement, summarize, timed } from "./measure";

type Fixture = ReturnType<typeof makeFixtures>;
type Compiled = readonly [string, readonly unknown[]];
interface Hit {
  readonly id?: string;
  readonly item?: { readonly id: string };
}
interface Option {
  readonly compiled?: Compiled;
  readonly run: Effect.Effect<
    { rows: readonly Hit[]; truncated: boolean },
    SqlError
  >;
}

const DAY = 86_400_000;
const scanCap = 2000;
const timeBoxMs = 150;

const isTimeout = (error: SqlError) =>
  String(error.cause).includes("statement timeout");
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

const headCte = `
  WITH recent AS MATERIALIZED (
    SELECT e.id, e.occurred_at, e.search_terms, e.org_id, e.source_id FROM ledger.events e
    WHERE e.org_id = $1 ORDER BY e.occurred_at DESC, e.id DESC LIMIT ${scanCap}
  ), head AS MATERIALIZED (
    SELECT e.id, e.occurred_at FROM recent e WHERE e.search_terms @> $2::text[] AND ${visible}
    ORDER BY e.occurred_at DESC, e.id DESC LIMIT 26
  )`;

const headOnly = `${headCte}
  SELECT hit.id, hit.occurred_at, e.body -> 'title' AS title
  FROM head hit JOIN ledger.events e ON e.id = hit.id
  ORDER BY hit.occurred_at DESC, hit.id DESC`;

const twoPhase = (forceTail: boolean) => `${headCte}, tail AS (
    SELECT e.id, e.occurred_at FROM ledger.events e
    WHERE ${match} ${forceTail ? "" : "AND (SELECT count(*) FROM head) < 26"}
      AND e.occurred_at < (SELECT min(occurred_at) FROM recent)
    ORDER BY e.occurred_at + interval '0' DESC, e.id DESC LIMIT 26
  )
  SELECT hit.id, hit.occurred_at, e.body -> 'title' AS title
  FROM (SELECT * FROM head UNION ALL SELECT * FROM tail) hit
  JOIN ledger.events e ON e.id = hit.id
  ORDER BY hit.occurred_at DESC, hit.id DESC LIMIT 26`;

const stepBoxMs = 120;

const stepHead = `
  WITH recent AS MATERIALIZED (
    SELECT e.id, e.occurred_at, e.search_terms, e.org_id, e.source_id FROM ledger.events e
    WHERE e.org_id = $1 ORDER BY e.occurred_at DESC, e.id DESC LIMIT ${scanCap}
  ), edge AS (
    SELECT occurred_at, id, (SELECT count(*) FROM recent)::int AS scanned
    FROM recent ORDER BY occurred_at, id LIMIT 1
  ), head AS MATERIALIZED (
    SELECT e.id, e.occurred_at FROM recent e WHERE e.search_terms @> $2::text[] AND ${visible}
    ORDER BY e.occurred_at DESC, e.id DESC LIMIT 26
  )
  SELECT hit.id, hit.occurred_at, e.body -> 'title' AS title,
    edge.occurred_at AS edge_at, edge.id AS edge_id, edge.scanned
  FROM edge LEFT JOIN head hit ON true LEFT JOIN ledger.events e ON e.id = hit.id
  ORDER BY hit.occurred_at DESC, hit.id DESC`;

const stepTail = `
  WITH hits AS MATERIALIZED (
    SELECT e.id, e.occurred_at, e.org_id, e.source_id FROM ledger.events e
    WHERE e.org_id = $1 AND e.search_terms @> $2::text[]
  )
  SELECT h.id, h.occurred_at, e.body -> 'title' AS title
  FROM hits h JOIN ledger.events e ON e.id = h.id
  WHERE (h.occurred_at, h.id) < ($3::timestamptz, $4::text) AND EXISTS (
    SELECT 1 FROM ledger.sources s WHERE s.org_id = h.org_id AND s.id = h.source_id AND s.enabled)
  ORDER BY h.occurred_at DESC, h.id DESC LIMIT $5`;

interface HeadRow extends Hit {
  readonly edge_at: Date;
  readonly edge_id: string;
  readonly scanned: number;
}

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

export interface SearchScope {
  readonly medium?: string;
  readonly options?: readonly string[];
}

export const searchWorkload = (
  sql: PgClient.PgClient,
  fixture: Fixture,
  secret: string,
  rounds: number,
  scope: SearchScope = {}
) =>
  Effect.gen(function* () {
    const org = fixture.hotOrgId;
    const terms = (q: string) => `{${blindTerms(secret, org, q).join(",")}}`;
    const df = (word: string) =>
      sql
        .unsafe<{ df: number }>(
          "SELECT count(*)::int AS df FROM ledger.events e WHERE e.org_id = $1 AND e.search_terms @> $2::text[]",
          [org, terms(word)]
        )
        .pipe(Effect.map(([row]) => ({ word, df: row.df })));
    const frequencies = yield* Effect.forEach(
      scope.medium ? [scope.medium] : candidates,
      df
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
    const statement = (compiled: Compiled): Option => ({
      compiled,
      run: sql
        .unsafe<Hit>(compiled[0], compiled[1])
        .pipe(Effect.map((rows) => ({ rows, truncated: false }))),
    });
    const timeboxed =
      (forceTail: boolean) =>
      (q: string): Option => {
        const params = [org, terms(q)];
        return {
          run: sql
            .withTransaction(
              Effect.zipRight(
                sql`SET LOCAL statement_timeout = ${sql.literal(`'${timeBoxMs}ms'`)}`,
                sql.unsafe<Hit>(twoPhase(forceTail), params)
              )
            )
            .pipe(
              Effect.map((rows) => ({ rows, truncated: false })),
              Effect.catchIf(isTimeout, () =>
                sql
                  .unsafe<Hit>(headOnly, params)
                  .pipe(Effect.map((rows) => ({ rows, truncated: true })))
              )
            ),
        };
      };
    const twoStep =
      (forceTail: boolean) =>
      (q: string): Option => ({
        run: Effect.gen(function* () {
          const rows = yield* sql.unsafe<HeadRow>(stepHead, [org, terms(q)]);
          const head = rows.filter((row) => row.id !== null);
          const [edge] = rows;
          const exhausted = !edge || edge.scanned < scanCap;
          if (exhausted || (head.length >= 26 && !forceTail)) {
            return { rows: head, truncated: false };
          }
          return yield* sql
            .withTransaction(
              Effect.zipRight(
                sql`SET LOCAL statement_timeout = ${sql.literal(`'${stepBoxMs}ms'`)}`,
                sql.unsafe<Hit>(stepTail, [
                  org,
                  terms(q),
                  edge.edge_at,
                  edge.edge_id,
                  forceTail ? 26 : 26 - head.length,
                ])
              )
            )
            .pipe(
              Effect.map((tail) => ({
                rows: [...head, ...tail].slice(0, 26),
                truncated: false,
              })),
              Effect.catchIf(isTimeout, () =>
                Effect.succeed({ rows: head, truncated: true })
              )
            );
        }),
      });
    const options: Record<string, (q: string) => Option> = {
      baseline: (q) => statement(baseline(q)),
      "window-30d": (q) => statement(baseline(q, from30)),
      "two-phase": (q) => statement([twoPhase(false), [org, terms(q)]]),
      "two-phase-forced-tail": (q) =>
        statement([twoPhase(true), [org, terms(q)]]),
      "two-phase-timeboxed": timeboxed(false),
      "two-phase-timeboxed-forced-tail": timeboxed(true),
      "two-step": twoStep(false),
      "two-step-forced-tail": twoStep(true),
      "expanding-windows": (q) =>
        statement([windowed, [org, terms(q), fixture.asOf]]),
    };
    const chosen = Object.entries(options).filter(
      ([option]) => !scope.options || scope.options.includes(option)
    );
    const cases = chosen.flatMap(([option, build]) =>
      Object.entries(queries).map(([query, text]) => ({
        name: `${option}/${query}`,
        query,
        option: build(text),
      }))
    );
    const reader = (offset: number) =>
      Effect.forEach(
        Array.from(
          { length: rounds * cases.length },
          (_, i) => cases[(i + offset) % cases.length]
        ),
        ({ name, option }) =>
          timed(option.run).pipe(
            Effect.map(({ ms, value }) => ({
              name,
              ms,
              hits: value.rows.length,
              truncated: value.truncated,
              ids: value.rows.slice(0, 25).map((row) => row.id ?? row.item?.id),
            }))
          )
      );
    const readers = Effect.forEach([0, 3], reader, { concurrency: 2 }).pipe(
      Effect.map((rows) => rows.flat())
    );
    const reference = new Map(
      yield* Effect.forEach(Object.entries(queries), ([query, text]) =>
        statement(baseline(text)).run.pipe(
          Effect.map(
            ({ rows: hits }) =>
              [
                query,
                hits.slice(0, 25).map((row) => row.id ?? row.item?.id),
              ] as const
          )
        )
      )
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
      cases.filter(
        ({ name, option }) => option.compiled && !name.endsWith("/broad")
      ),
      ({ name, option }) =>
        explainStatement(sql, {
          compile: () => option.compiled ?? ["", []],
        }).pipe(Effect.map((plan) => ({ name, plan })))
    );
    const report = (samples: typeof idle) =>
      cases.map(({ name, query }) => {
        const matched = samples.filter((row) => row.name === name);
        const ms = matched.map((row) => row.ms);
        const complete = matched.filter((row) => !row.truncated);
        const exact = reference.get(query) ?? [];
        return {
          ...summarize(name, ms),
          max: Math.max(...ms),
          hits: Math.max(...matched.map((row) => row.hits)),
          truncated: matched.length - complete.length,
          sameIdsAsExact: complete.every(
            (row) => JSON.stringify(row.ids) === JSON.stringify(exact)
          ),
          truncatedArePrefixOfExact: matched
            .filter((row) => row.truncated)
            .every((row) => row.ids.every((id, i) => id === exact[i])),
        };
      });
    const worst = (summaries: ReturnType<typeof report>) =>
      chosen.map(([option]) => {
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
      timeBoxMs,
      stepBoxMs,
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
