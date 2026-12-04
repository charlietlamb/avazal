import type { PgClient } from "@effect/sql-pg";
import { Clock, Effect } from "effect";
import type { EventInput } from "../src/event";
import { appendStatement } from "../src/postgres/append";
import { chainStatement } from "../src/postgres/chain";
import {
  byId,
  bySubject,
  type RefNeighbors,
} from "../src/postgres/chain-neighbors";
import { normalize } from "../src/postgres/normalize";
import { rolledBack } from "./data-model-rollback";
import { bridge, linkKey, relClass } from "./data-model-schema";
import type { makeFixtures } from "./fixtures";
import {
  benchmark,
  explainStatement,
  measureStatement,
  summarize,
  timed,
} from "./measure";

type Fixture = ReturnType<typeof makeFixtures>;
type Row = Parameters<typeof appendStatement>[3][number];

const source = "src_zzzzzzzzzzzzzzzzzzzzzzzzzz";

export const edgeNeighbors: RefNeighbors = (scope) => {
  const { sql, orgId } = scope;
  const side = (from: string, to: string) => sql`
    select candidate.id
    from (
      select distinct ed.target
      from origins origin
      cross join lateral (
        select ed.${sql(to)} as target from ledger_dm.edges ed
        where ed.org_id = ${orgId} and ed.bridge
          and ed.${sql(from)} in (origin.id, origin.subject collate "C")
        offset 0
      ) ed
    ) linked
    cross join lateral (
      ${byId(scope, sql`linked.target`)}
      union
      (${bySubject(scope, sql`linked.target`)})
    ) candidate
  `;
  return sql`${side("from_ref", "to_ref")} union all ${side("to_ref", "from_ref")}`;
};

const appendWithEdges = (
  sql: PgClient.PgClient,
  org: string,
  rows: readonly Row[]
) => sql`
  WITH batch AS MATERIALIZED (
    SELECT * FROM jsonb_to_recordset(${JSON.stringify(rows)}::jsonb) AS i (
      ord int, id text, actor text, body jsonb, dedupe_key text, fingerprint text,
      occurred_at timestamptz, received_at timestamptz, refs jsonb,
      search_terms text[], subject text, time_source text, type text)
  ), fresh AS (
    INSERT INTO ledger.events (id, org_id, source_id, actor, body, dedupe_key, fingerprint,
      occurred_at, received_at, search_terms, subject, time_source, type)
    SELECT id, ${org}, ${source}, actor, body, dedupe_key, fingerprint, occurred_at, received_at,
      search_terms, subject, time_source, type
    FROM batch ORDER BY ord
    ON CONFLICT (org_id, source_id, dedupe_key) DO NOTHING
    RETURNING id, seq
  ), refs AS (
    SELECT fresh.id, fresh.seq, r.target, r.rel, r.basis AS tier,
      ${sql.literal(relClass("r.rel"))} AS rel_class
    FROM fresh JOIN batch USING (id)
    CROSS JOIN LATERAL jsonb_to_recordset(batch.refs) AS r(target text, rel text, basis text)
  ), linked AS (
    INSERT INTO ledger_dm.edges
    SELECT ${org}, ${sql.literal(linkKey("id", "target", "rel"))}, id, target, rel, rel_class, tier, 1,
      ${sql.literal(bridge("rel_class", "tier"))}, seq
    FROM refs ON CONFLICT DO NOTHING
  )
  UPDATE ledger.watermarks SET seq = (SELECT max(seq) FROM fresh)
  WHERE org_id = ${org} AND EXISTS (SELECT 1 FROM fresh)
`;

export const assertLinks = (
  sql: PgClient.PgClient,
  org: string,
  links: readonly {
    from: string;
    to: string;
    rel: string;
    tier: string;
    confidence: number;
  }[]
) => sql<{ seq: string }>`
  WITH batch AS (
    SELECT * FROM jsonb_to_recordset(${JSON.stringify(links)}::jsonb)
      AS b("from" text, "to" text, rel text, tier text, confidence real)
  ), logged AS (
    INSERT INTO ledger_dm.link_log
      (org_id, key, op, from_ref, to_ref, rel, tier, confidence, method, linker_version, evidence)
    SELECT ${org}, ${sql.literal(linkKey('"from"', '"to"', "rel"))}, 'assert', "from", "to", rel, tier,
      confidence, 'url', 'linker@bench', jsonb_build_array(jsonb_build_object('field', 'text'))
    FROM batch ON CONFLICT DO NOTHING RETURNING *
  ), projected AS (
    INSERT INTO ledger_dm.edges
    SELECT org_id, key, from_ref, to_ref, rel, ${sql.literal(relClass("rel"))}, tier, confidence,
      ${sql.literal(bridge(relClass("rel"), "tier"))}, seq
    FROM logged
    ON CONFLICT (org_id, key) DO UPDATE SET tier = excluded.tier, confidence = excluded.confidence,
      bridge = excluded.bridge, seq = excluded.seq
    WHERE ledger_dm.edges.tier NOT IN ('confirmed', 'rejected')
      OR excluded.tier IN ('confirmed', 'rejected')
    RETURNING seq
  ), mark AS (
    UPDATE ledger.watermarks SET seq = greatest(seq, (SELECT max(seq) FROM logged))
    WHERE org_id = ${org} AND EXISTS (SELECT 1 FROM logged)
  )
  SELECT seq::text FROM projected
`;

const refInputs = (fixture: Fixture) => {
  const inputs: EventInput[] = [];
  for (const row of fixture.events) {
    if (row.orgId === fixture.hotOrgId && row.input.refs.length > 0) {
      inputs.push(row.input);
    }
    if (inputs.length === 100) {
      break;
    }
  }
  return inputs;
};

export const ingestRows = (fixture: Fixture, secret: string) =>
  Effect.gen(function* () {
    const org = fixture.hotOrgId;
    const now = yield* Clock.currentTimeMillis;
    const inputs = refInputs(fixture);
    return (run: number): Row[] =>
      inputs.flatMap((input, ord) => {
        const result = normalize(
          {
            ...input,
            subject: `spike:dm/${now}/${run}/${ord}`,
            idempotencyKey: `dm-${now}-${run}-${ord}`,
          },
          org,
          secret,
          now,
          undefined
        );
        return result.kind === "ready" ? [{ ...result.row, ord }] : [];
      });
  });

const withSource = <A, E, R>(
  sql: PgClient.PgClient,
  org: string,
  statement: Effect.Effect<A, E, R>
) =>
  Effect.zipRight(
    sql`INSERT INTO ledger.sources (org_id, id) VALUES (${org}, ${source}) ON CONFLICT DO NOTHING`,
    statement
  );

export const rolledBackAppend = (
  sql: PgClient.PgClient,
  org: string,
  rows: readonly Row[]
) =>
  rolledBack(
    sql,
    org,
    withSource(sql, org, appendStatement(sql, org, source, rows))
  );

export const linkWorkload = (
  sql: PgClient.PgClient,
  fixture: Fixture,
  secret: string,
  runs: number
) =>
  Effect.gen(function* () {
    const org = fixture.hotOrgId;
    const rows = yield* ingestRows(fixture, secret);
    const slack = yield* sql<{ subject: string }>`
      SELECT subject FROM ledger.events WHERE org_id = ${org} AND type LIKE 'slack.%'
      ORDER BY seq LIMIT ${100 * (runs + 1)}`;
    const [pr] = yield* sql<{ subject: string }>`
      SELECT subject FROM ledger.events WHERE org_id = ${org}
        AND type = 'github.pull_request.opened' ORDER BY seq LIMIT 1`;
    const links = (run: number) =>
      slack.slice(run * 100, run * 100 + 100).map(({ subject }) => ({
        from: subject,
        to: pr.subject,
        rel: "discusses",
        tier: "extracted",
        confidence: 1,
      }));
    const root =
      fixture.chains.find((chain) => chain.orgId === org)?.deploySubject ?? "";
    const cases = [
      yield* benchmark("append-100-refs", runs, (i) =>
        rolledBackAppend(sql, org, rows(i))
      ),
      yield* benchmark("append-100-edges", runs, (i) =>
        rolledBack(
          sql,
          org,
          withSource(sql, org, appendWithEdges(sql, org, rows(i)))
        )
      ),
      yield* benchmark("link-log-append-100", runs, (i) =>
        rolledBack(sql, org, assertLinks(sql, org, links(i)))
      ),
      yield* measureStatement(
        sql,
        runs,
        "chain-refs",
        chainStatement(sql, org, { ref: root })
      ),
      yield* measureStatement(
        sql,
        runs,
        "chain-edges",
        chainStatement(sql, org, { ref: root }, edgeNeighbors)
      ),
    ];
    const iterations = Array.from({ length: runs }, (_, i) => i);
    const writer = Effect.forEach(iterations, (i) =>
      timed(rolledBackAppend(sql, org, rows(i))).pipe(
        Effect.map(({ ms }) => ms)
      )
    );
    const linker = Effect.forEach(iterations, (i) =>
      rolledBack(sql, org, assertLinks(sql, org, links(i)))
    );
    const contended = (withLinker: boolean) =>
      Effect.all([writer, writer, withLinker ? linker : Effect.void], {
        concurrency: 3,
      }).pipe(
        Effect.map(([a, b]) =>
          summarize(
            `append-100-two-writers${withLinker ? "-plus-linker" : ""}`,
            [...a, ...b]
          )
        )
      );
    cases.push(yield* contended(false), yield* contended(true));
    const linkPlan = yield* rolledBack(
      sql,
      org,
      explainStatement(sql, assertLinks(sql, org, links(runs)))
    );
    return { root, cases, linkPlan };
  });
