import type { PgClient } from "@effect/sql-pg";
import { Effect } from "effect";
import { assertLinks, type LinkInput } from "./data-model-links";
import { rolledBack } from "./data-model-rollback";
import type { makeFixtures } from "./fixtures";
import { benchmark, explainStatement } from "./measure";

type Fixture = ReturnType<typeof makeFixtures>;

const triggers = [
  ["trg_dm_p0_a", "P0"],
  ["trg_dm_p0_b", "P0"],
  ["trg_dm_p1", "P1"],
  ["trg_dm_p0_c", "P0"],
  ["trg_dm_p2", "P2"],
] as const;

const has = (kind: string, type: string, extra = "") => `EXISTS (
  SELECT 1 FROM ledger_dm.work_members m
  JOIN ledger.events e ON e.org_id = m.org_id AND e.subject = m.subject COLLATE "default"
  WHERE m.org_id = $1 AND m.work_id = $2 AND m.kind = '${kind}' AND m.until_seq IS NULL
    AND e.type = '${type}' ${extra}
    AND EXISTS (SELECT 1 FROM ledger.sources s WHERE s.org_id = e.org_id AND s.id = e.source_id AND s.enabled))`;

const evaluateSql = `
  WITH evaluated AS (
    SELECT t.id AS trigger_id,
      ${has("touches", "github.deployment.succeeded")}
      AND ${has("part_of", "linear.issue.created", "AND e.body -> 'data' ->> 'priority' = t.priority")}
      AND ${has("part_of", "agent.session.completed")} AS holds
    FROM (VALUES ${triggers.map(([id, p]) => `('${id}', '${p}')`).join(", ")}) t(id, priority)
  ), prev AS (
    SELECT trigger_id, holds FROM ledger_dm.trigger_state WHERE org_id = $1 AND work_id = $2
  ), next AS (
    INSERT INTO ledger_dm.trigger_state AS s (org_id, trigger_id, work_id, holds, seq)
    SELECT $1, trigger_id, $2, holds, $3::bigint FROM evaluated
    ON CONFLICT (org_id, trigger_id, work_id) DO UPDATE SET holds = excluded.holds, seq = excluded.seq
    RETURNING trigger_id, holds
  ), fired AS (
    INSERT INTO ledger_dm.fires (org_id, trigger_id, work_id, cause, op, cause_seq)
    SELECT $1, next.trigger_id, $2, $4, 'fire', $3::bigint
    FROM next LEFT JOIN prev USING (trigger_id)
    WHERE next.holds AND NOT coalesce(prev.holds, false)
    ON CONFLICT DO NOTHING RETURNING trigger_id, op
  ), compensated AS (
    INSERT INTO ledger_dm.fires (org_id, trigger_id, work_id, cause, op, cause_seq)
    SELECT $1, f.trigger_id, $2, f.cause, 'compensate', $3::bigint
    FROM next JOIN prev USING (trigger_id)
    JOIN ledger_dm.fires f ON f.org_id = $1 AND f.trigger_id = next.trigger_id AND f.work_id = $2
      AND f.op = 'fire' AND f.cause = $4
    WHERE prev.holds AND NOT next.holds
    ON CONFLICT DO NOTHING RETURNING trigger_id, op
  )
  SELECT * FROM fired UNION ALL SELECT * FROM compensated`;

const evaluate = (
  sql: PgClient.PgClient,
  org: string,
  work: string,
  seq: string,
  cause: string
) =>
  sql
    .unsafe<{ trigger_id: string; op: string }>(evaluateSql, [
      org,
      work,
      seq,
      cause,
    ])
    .pipe(
      Effect.map((rows) => rows.map((row) => `${row.op}:${row.trigger_id}`))
    );

export const triggerWorkload = (
  sql: PgClient.PgClient,
  fixture: Fixture,
  runs: number
) =>
  Effect.gen(function* () {
    const org = fixture.hotOrgId;
    const chain = fixture.chains.find(
      (c) => c.orgId === org && c.matchesP0Trigger
    );
    if (!chain) {
      return yield* Effect.fail("No P0 fixture chain in the hot org");
    }
    const [{ work }] = yield* sql<{ work: string }>`
      SELECT work_id AS work FROM ledger_dm.work_members
      WHERE org_id = ${org} AND subject = ${chain.prSubject} AND kind = 'part_of' AND until_seq IS NULL`;
    const ships = (tier: string): LinkInput => ({
      from: chain.deploySubject,
      to: chain.prSubject,
      rel: "ships",
      tier,
      confidence: tier === "inferred" ? 0.8 : 1,
    });
    const keyOf = (seq: string) =>
      sql<{
        key: string;
      }>`SELECT encode(key, 'hex') AS key FROM ledger_dm.link_log
        WHERE org_id = ${org} AND seq = ${seq}::bigint`.pipe(
        Effect.map(([row]) => row.key)
      );
    const detach = sql`DELETE FROM ledger_dm.work_members
      WHERE org_id = ${org} AND subject = ${chain.deploySubject} AND work_id = ${work}`;
    const assertAndEvaluate = (input: LinkInput) =>
      Effect.gen(function* () {
        const [edge] = yield* assertLinks(sql, org, [input]);
        if (input.tier === "inferred" || !edge) {
          return [];
        }
        const key = yield* keyOf(edge.seq);
        const attached = yield* sql`
          INSERT INTO ledger_dm.work_members (org_id, subject, work_id, kind, via_key, seq)
          VALUES (${org}, ${chain.deploySubject}, ${work}, 'touches', decode(${key}, 'hex'), ${edge.seq}::bigint)
          ON CONFLICT DO NOTHING RETURNING subject`;
        return attached.length
          ? yield* evaluate(sql, org, work, edge.seq, key)
          : [];
      });
    const retractAndEvaluate = Effect.gen(function* () {
      const [edge] = yield* assertLinks(sql, org, [
        { ...ships("extracted"), op: "retract" },
      ]);
      const key = yield* keyOf(edge.seq);
      yield* sql`UPDATE ledger_dm.work_members SET until_seq = ${edge.seq}::bigint
        WHERE org_id = ${org} AND subject = ${chain.deploySubject} AND work_id = ${work}
          AND until_seq IS NULL`;
      return yield* evaluate(sql, org, work, edge.seq, key);
    });
    const replay = sql<{ seq: string; key: string }>`
      SELECT seq::text, encode(key, 'hex') AS key FROM ledger_dm.link_log
      WHERE org_id = ${org} AND from_ref = ${chain.deploySubject} ORDER BY seq DESC LIMIT 1`.pipe(
      Effect.flatMap(([last]) => evaluate(sql, org, work, last.seq, last.key))
    );
    const sequence = Effect.gen(function* () {
      yield* detach;
      return {
        lateTrustedLink: yield* assertAndEvaluate(ships("extracted")),
        replay: yield* replay,
        retraction: yield* retractAndEvaluate,
        replayRetraction: yield* replay,
        reassertSameKey: yield* assertAndEvaluate(ships("extracted")),
        replayReassert: yield* replay,
      };
    });
    const outcome = yield* rolledBack(sql, org, sequence);
    const plan = yield* rolledBack(
      sql,
      org,
      explainStatement(sql, {
        compile: () => [evaluateSql, [org, work, "0", "bench"]],
      })
    );
    return {
      work,
      outcome,
      cases: [
        yield* benchmark("late-extracted-link-reevaluate", runs, () =>
          rolledBack(
            sql,
            org,
            Effect.zipRight(detach, assertAndEvaluate(ships("extracted")))
          )
        ),
        yield* benchmark("retracted-link-compensate", runs, () =>
          rolledBack(
            sql,
            org,
            Effect.zipRight(
              Effect.zipRight(detach, assertAndEvaluate(ships("extracted"))),
              retractAndEvaluate
            )
          )
        ),
        yield* benchmark("late-inferred-link-no-eval", runs, () =>
          rolledBack(
            sql,
            org,
            Effect.zipRight(detach, assertAndEvaluate(ships("inferred")))
          )
        ),
      ],
      plan,
    };
  });
