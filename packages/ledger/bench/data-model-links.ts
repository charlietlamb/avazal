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

export const edgeNeighbors =
  (asOf?: string): RefNeighbors =>
  (scope) => {
    const { sql, orgId } = scope;
    const edges = (from: string, to: string, live: boolean) => sql`
      select ed.${sql(to)} as target from ledger_dm.edges ed
      where ed.org_id = ${orgId} and ed.bridge
        and ed.${sql(from)} in (origin.id, origin.subject collate "C")
        and ${
          live
            ? sql`ed.until_seq is null`
            : sql`ed.until_seq is not null and ed.until_seq > ${asOf}::bigint`
        }
        ${asOf ? sql`and ed.seq <= ${asOf}::bigint` : sql``}
    `;
    const side = (from: string, to: string) => sql`
    select candidate.id
    from (
      select distinct ed.target
      from origins origin
      cross join lateral (
        ${edges(from, to, true)}
        ${asOf ? sql`union all ${edges(from, to, false)}` : sql``}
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
      (org_id, key, from_ref, to_ref, rel, rel_class, tier, confidence, bridge, seq)
    SELECT ${org}, ${sql.literal(linkKey("id", "target", "rel"))}, id, target, rel, rel_class, tier, 1,
      ${sql.literal(bridge("rel_class", "tier"))}, seq
    FROM refs ON CONFLICT DO NOTHING
  )
  UPDATE ledger.watermarks SET seq = (SELECT max(seq) FROM fresh)
  WHERE org_id = ${org} AND EXISTS (SELECT 1 FROM fresh)
`;

export interface LinkInput {
  readonly confidence: number;
  readonly decidedBy?: string;
  readonly evidence?: unknown;
  readonly from: string;
  readonly op?: "assert" | "retract";
  readonly rel: string;
  readonly tier: string;
  readonly to: string;
  readonly version?: string;
}

const logAndClose = (
  sql: PgClient.PgClient,
  org: string,
  links: readonly LinkInput[]
) => sql<{ seq: string; op: string }>`
  WITH input AS (
    SELECT b.*, ${sql.literal(linkKey('b."from"', 'b."to"', "b.rel"))} AS key,
      sha256(convert_to(b.evidence::text, 'UTF8')) AS evidence_hash
    FROM jsonb_to_recordset(${JSON.stringify(
      links.map((link) => ({
        ...link,
        op: link.op ?? "assert",
        version: link.version ?? "linker@bench",
        decided_by: link.decidedBy ?? null,
        evidence: link.evidence ?? [{ field: "text" }],
      }))
    )}::jsonb) AS b("from" text, "to" text, rel text, tier text, confidence real, op text,
      version text, decided_by text, evidence jsonb)
  ), batch AS (
    SELECT DISTINCT ON (key) * FROM input ORDER BY key
  ), changed AS (
    SELECT batch.*, current.tier AS current_tier FROM batch
    LEFT JOIN LATERAL (
      SELECT l.op, l.tier, l.confidence, l.linker_version, l.evidence_hash FROM ledger_dm.link_log l
      WHERE l.org_id = ${org} AND l.key = batch.key
        AND (l.decided_by IS NULL) = (batch.decided_by IS NULL)
      ORDER BY l.seq DESC LIMIT 1
    ) last ON true
    LEFT JOIN ledger_dm.edges current
      ON current.org_id = ${org} AND current.key = batch.key AND current.until_seq IS NULL
    WHERE CASE batch.op WHEN 'retract' THEN last.op = 'assert'
      ELSE last.op IS DISTINCT FROM 'assert'
        OR (last.tier, last.confidence, last.linker_version, last.evidence_hash)
          IS DISTINCT FROM (batch.tier, batch.confidence, batch.version, batch.evidence_hash) END
  ), logged AS (
    INSERT INTO ledger_dm.link_log (org_id, key, op, from_ref, to_ref, rel, tier, confidence, method,
      linker_version, evidence, evidence_hash, decided_by)
    SELECT ${org}, key, op, "from", "to", rel, tier, confidence,
      CASE WHEN decided_by IS NULL THEN 'bench' ELSE 'human' END, version, evidence, evidence_hash, decided_by
    FROM changed ORDER BY key
    RETURNING seq, key, op, decided_by
  ), projected AS (
    SELECT logged.* FROM logged JOIN changed USING (key)
    WHERE logged.decided_by IS NOT NULL OR changed.current_tier IS NULL
      OR changed.current_tier NOT IN ('confirmed', 'rejected')
  ), closed AS (
    UPDATE ledger_dm.edges ed SET until_seq = projected.seq FROM projected
    WHERE ed.org_id = ${org} AND ed.key = projected.key AND ed.until_seq IS NULL
  ), mark AS (
    UPDATE ledger.watermarks SET seq = greatest(seq, (SELECT max(seq) FROM logged))
    WHERE org_id = ${org} AND EXISTS (SELECT 1 FROM logged)
  )
  SELECT seq::text, op FROM projected
`;

export const assertLinks = (
  sql: PgClient.PgClient,
  org: string,
  links: readonly LinkInput[]
) =>
  Effect.gen(function* () {
    const projected = yield* logAndClose(sql, org, links);
    const opened = projected
      .filter((row) => row.op === "assert")
      .map((row) => row.seq);
    if (opened.length > 0) {
      yield* sql`
        INSERT INTO ledger_dm.edges (org_id, key, from_ref, to_ref, rel, rel_class, tier, confidence,
          bridge, version, evidence_hash, seq)
        SELECT org_id, key, from_ref, to_ref, rel, ${sql.literal(relClass("rel"))}, tier, confidence,
          ${sql.literal(bridge(relClass("rel"), "tier"))}, linker_version, evidence_hash, seq
        FROM ledger_dm.link_log WHERE org_id = ${org} AND seq IN ${sql.in(opened)}`;
    }
    return projected;
  });

const reassertion = (sql: PgClient.PgClient, org: string, pr: string) =>
  Effect.gen(function* () {
    const link = {
      from: "slack:dm/h8-thread",
      to: pr,
      rel: "discusses",
      tier: "inferred",
      confidence: 0.8,
      version: "linker@1/judge:jev-1.13.0",
    };
    const steps = [
      ["assert", link],
      ["rerun", link],
      ["retract", { ...link, op: "retract" }],
      ["re-assert same version", link],
      ["confidence change same version", { ...link, confidence: 0.9 }],
      [
        "human reject",
        { ...link, tier: "rejected", confidence: 0, decidedBy: "per_bench" },
      ],
      ["machine assert behind human", { ...link, confidence: 0.95 }],
      ["machine rerun behind human", { ...link, confidence: 0.95 }],
    ] as const;
    return yield* Effect.forEach(steps, ([step, input]) =>
      Effect.gen(function* () {
        const before = yield* sql<{ n: number }>`
          SELECT count(*)::int AS n FROM ledger_dm.link_log
          WHERE org_id = ${org} AND from_ref = ${link.from}`;
        yield* assertLinks(sql, org, [input]);
        const [after] = yield* sql<{
          n: number;
          tier: string | null;
          confidence: number | null;
        }>`
          SELECT (SELECT count(*)::int FROM ledger_dm.link_log
              WHERE org_id = ${org} AND from_ref = ${link.from}) AS n,
            ed.tier, ed.confidence
          FROM (SELECT 1) one
          LEFT JOIN ledger_dm.edges ed ON ed.org_id = ${org}
            AND ed.from_ref = ${link.from} AND ed.until_seq IS NULL`;
        return {
          step,
          logged: after.n - before[0].n,
          current: after.tier && `${after.tier} ${after.confidence}`,
        };
      })
    );
  });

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
        chainStatement(sql, org, { ref: root }, edgeNeighbors())
      ),
    ];
    const [{ asOf }] = yield* sql<{ asOf: string }>`
      SELECT last_value::text AS "asOf" FROM ledger_dm.seq`;
    cases.push(
      yield* measureStatement(
        sql,
        runs,
        "chain-edges-as-of",
        chainStatement(sql, org, { ref: root }, edgeNeighbors(asOf))
      )
    );
    const reruns = yield* Effect.forEach(iterations(runs), (i) =>
      rolledBack(
        sql,
        org,
        Effect.zipRight(
          assertLinks(sql, org, links(i)),
          timed(assertLinks(sql, org, links(i)))
        )
      )
    );
    cases.push(
      summarize(
        "link-log-rerun-100-deduped",
        reruns.map(({ ms }) => ms)
      )
    );
    const chainAt = (at?: string) =>
      chainStatement(sql, org, { ref: root }, edgeNeighbors(at)).pipe(
        Effect.map(([row]) => JSON.stringify(row))
      );
    const snapshot = yield* rolledBack(
      sql,
      org,
      Effect.gen(function* () {
        const before = yield* chainAt();
        const edges = yield* sql<{ from: string; to: string; rel: string }>`
          SELECT ed.from_ref AS "from", ed.to_ref AS "to", ed.rel FROM ledger_dm.edges ed
          WHERE ed.org_id = ${org} AND ed.bridge AND ed.until_seq IS NULL AND ed.from_ref IN (
            SELECT id FROM ledger.events WHERE org_id = ${org} AND subject = ${root})`;
        yield* assertLinks(
          sql,
          org,
          edges.map((edge) => ({
            ...edge,
            tier: "rejected",
            confidence: 0,
            decidedBy: "per_bench",
          }))
        );
        return {
          rejected: edges.length,
          pinnedUnchanged: (yield* chainAt(asOf)) === before,
          liveChanged: (yield* chainAt()) !== before,
        };
      })
    );
    const writer = Effect.forEach(iterations(runs), (i) =>
      timed(rolledBackAppend(sql, org, rows(i))).pipe(
        Effect.map(({ ms }) => ms)
      )
    );
    const linker = Effect.forEach(iterations(runs), (i) =>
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
      explainStatement(sql, logAndClose(sql, org, links(runs)))
    );
    const reasserted = yield* rolledBack(
      sql,
      org,
      reassertion(sql, org, pr.subject)
    );
    return { root, cases, snapshot, reasserted, linkPlan };
  });

const iterations = (runs: number) => Array.from({ length: runs }, (_, i) => i);
