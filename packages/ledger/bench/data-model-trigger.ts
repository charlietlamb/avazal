import type { PgClient } from "@effect/sql-pg";
import { Effect } from "effect";
import { assertLinks } from "./data-model-links";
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
  WHERE m.org_id = $1 AND m.work_id = $2 AND m.kind = '${kind}' AND e.type = '${type}' ${extra}
    AND EXISTS (SELECT 1 FROM ledger.sources s WHERE s.org_id = e.org_id AND s.id = e.source_id AND s.enabled))`;

const attach = (
  sql: PgClient.PgClient,
  org: string,
  deploy: string,
  work: string,
  seq: string
) => sql<{ subject: string }>`
  INSERT INTO ledger_dm.work_members (org_id, subject, work_id, kind, seq)
  VALUES (${org}, ${deploy}, ${work}, 'touches', ${seq}::bigint)
  ON CONFLICT DO NOTHING RETURNING subject`;

const evaluate = (
  sql: PgClient.PgClient,
  org: string,
  work: string,
  seq: string
) =>
  sql.unsafe<{ trigger_id: string }>(
    `WITH evaluated AS (
      SELECT t.id AS trigger_id,
        ${has("touches", "github.deployment.succeeded")}
        AND ${has("part_of", "linear.issue.created", "AND e.body -> 'data' ->> 'priority' = t.priority")}
        AND ${has("part_of", "agent.session.completed")} AS holds
      FROM (VALUES ${triggers.map(([id, p]) => `('${id}', '${p}')`).join(", ")}) t(id, priority)
    ), next AS (
      INSERT INTO ledger_dm.trigger_state AS s (org_id, trigger_id, work_id, holds, armed, transitions, seq)
      SELECT $1, trigger_id, $2, holds, true, holds::int, $3::bigint FROM evaluated
      ON CONFLICT (org_id, trigger_id, work_id) DO UPDATE SET
        holds = excluded.holds, seq = excluded.seq,
        transitions = s.transitions + (excluded.holds AND NOT s.holds AND s.armed)::int
      RETURNING trigger_id, holds, transitions
    )
    INSERT INTO ledger_dm.fires (org_id, trigger_id, work_id, transition, cause_seq)
    SELECT $1, trigger_id, $2, transitions, $3::bigint FROM next WHERE holds AND transitions > 0
    ON CONFLICT DO NOTHING RETURNING trigger_id`,
    [org, work, seq]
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
      WHERE org_id = ${org} AND subject = ${chain.prSubject} AND kind = 'part_of'`;
    const late = (tier: "extracted" | "inferred") =>
      Effect.gen(function* () {
        yield* sql`DELETE FROM ledger_dm.work_members
          WHERE org_id = ${org} AND subject = ${chain.deploySubject} AND work_id = ${work}`;
        const [edge] = yield* assertLinks(sql, org, [
          {
            from: chain.deploySubject,
            to: chain.prSubject,
            rel: "ships",
            tier,
            confidence: tier === "inferred" ? 0.8 : 1,
          },
        ]);
        if (tier === "inferred" || !edge) {
          return { fired: [], replayed: [] };
        }
        const attached = yield* attach(
          sql,
          org,
          chain.deploySubject,
          work,
          edge.seq
        );
        const fired = attached.length
          ? yield* evaluate(sql, org, work, edge.seq)
          : [];
        const replayed = yield* evaluate(sql, org, work, edge.seq);
        return {
          fired: fired.map((f) => f.trigger_id),
          replayed: replayed.map((f) => f.trigger_id),
        };
      });
    const outcome = yield* rolledBack(sql, org, late("extracted"));
    const plan = yield* rolledBack(
      sql,
      org,
      explainStatement(sql, {
        compile: () => evaluate(sql, org, work, "0").compile(),
      })
    );
    return {
      work,
      outcome,
      cases: [
        yield* benchmark("late-extracted-link-reevaluate", runs, () =>
          rolledBack(sql, org, late("extracted"))
        ),
        yield* benchmark("late-inferred-link-no-eval", runs, () =>
          rolledBack(sql, org, late("inferred"))
        ),
      ],
      plan,
    };
  });
